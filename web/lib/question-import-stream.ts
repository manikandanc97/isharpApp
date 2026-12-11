import type { EmbeddedExcelImage } from "./excel-embedded-images";
import { prepareEmbeddedImageForUpload } from "./excel-image-upload";
import { getNestApiBaseUrl, getNestApiClient } from "./nest-api";
import {
  deduplicateImportRows,
  parseQuestionsWorkbook,
  type ImportResult,
  type ImportRow,
} from "./question-import-parser";

export {
  deduplicateImportRows,
  parseQuestionsWorkbook,
  type ImportResult,
  type ImportRow,
};

export type StreamSender = (value: unknown) => void;
export async function uploadImportImages(
  validImages: EmbeddedExcelImage[],
  records: Map<number, Record<string, unknown>>,
  token: string,
  totalRows: number,
  skippedCount: number,
  send: StreamSender,
): Promise<Map<number, string[]>> {
  const occupiedImageCells = new Set<string>();
  const uploadedPathsByRow = new Map<number, string[]>();
  const IMAGE_CONCURRENCY = 4;

  try {
    for (let i = 0; i < validImages.length; i += IMAGE_CONCURRENCY) {
      const chunk = validImages.slice(i, i + IMAGE_CONCURRENCY);
      await Promise.all(
        chunk.map(async (image) => {
          if (
            !image.columnName.endsWith("_image") &&
            !image.columnName.endsWith("_image_url")
          ) {
            throw new Error(
              `Image at row ${image.rowNumber} must be placed in an image column`,
            );
          }
          const imageCell = `${image.rowNumber}:${image.columnName}`;
          if (occupiedImageCells.has(imageCell)) {
            throw new Error(
              `Only one image is allowed in ${image.columnName} at row ${image.rowNumber}`,
            );
          }
          occupiedImageCells.add(imageCell);
          const record = records.get(image.rowNumber);
          if (!record) {
            throw new Error(
              `Image at row ${image.rowNumber} has no question data`,
            );
          }

          const uploadImage = await prepareEmbeddedImageForUpload(image);
          const imageBuffer = new ArrayBuffer(uploadImage.bytes.byteLength);
          new Uint8Array(imageBuffer).set(uploadImage.bytes);
          const form = new FormData();
          form.set(
            "file",
            new Blob([imageBuffer], { type: uploadImage.mimeType }),
            `excel-row-${image.rowNumber}.${uploadImage.extension}`,
          );

          const upload = await fetch(
            `${getNestApiBaseUrl()}/api/admin/question-media`,
            {
              method: "POST",
              headers: { Authorization: `Bearer ${token}` },
              body: form,
              cache: "no-store",
              signal: AbortSignal.timeout(12_000),
            },
          );
          const uploaded = (await upload.json().catch(() => ({}))) as {
            url?: string;
            path?: string;
            message?: string;
          };
          if (!upload.ok || (!uploaded?.path && !uploaded?.url)) {
            throw new Error(
              uploaded?.message ||
                `Failed to upload image at row ${image.rowNumber} to private question media storage.`,
            );
          }

          const storedRef = uploaded.path || uploaded.url!;
          record[image.columnName] = storedRef;
          if (uploaded.path) {
            const list = uploadedPathsByRow.get(image.rowNumber) ?? [];
            list.push(uploaded.path);
            uploadedPathsByRow.set(image.rowNumber, list);
          }
        }),
      );

      send({
        type: "progress",
        stage: "images",
        message: `Processed diagram ${Math.min(i + IMAGE_CONCURRENCY, validImages.length)} of ${validImages.length}...`,
        total: totalRows,
        processed: skippedCount,
        imported: 0,
        skipped: skippedCount,
        failed: 0,
      });
    }
    return uploadedPathsByRow;
  } catch (error) {
    const allPaths = Array.from(uploadedPathsByRow.values()).flat();
    await cleanupOrphanedImportMedia(allPaths, token);
    throw error;
  }
}

export async function cleanupOrphanedImportMedia(
  paths: string[],
  token: string,
): Promise<void> {
  const uniquePaths = Array.from(
    new Set(paths.map((p) => p.trim()).filter(Boolean)),
  );
  if (uniquePaths.length === 0) return;

  const CHUNK_SIZE = 100;
  for (let i = 0; i < uniquePaths.length; i += CHUNK_SIZE) {
    const chunk = uniquePaths.slice(i, i + CHUNK_SIZE);
    let response: Response | null = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      response = await fetch(
        `${getNestApiBaseUrl()}/api/admin/question-media/bulk-delete`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ paths: chunk }),
          cache: "no-store",
          signal: AbortSignal.timeout(15_000),
        },
      ).catch(() => null);

      if (response && response.status !== 429) {
        break;
      }
      if (attempt === 0 && response?.status === 429) {
        const retryAfterSec = Number(response.headers.get("retry-after") || "1");
        const delayMs = Math.min(
          Math.max(Number.isFinite(retryAfterSec) ? retryAfterSec * 1000 : 1000, 250),
          5_000,
        );
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }

    if (!response || response.status === 404) {
      // Fallback to bounded individual deletes if bulk endpoint is unavailable
      const CONCURRENCY = 10;
      for (let j = 0; j < chunk.length; j += CONCURRENCY) {
        const slice = chunk.slice(j, j + CONCURRENCY);
        await Promise.allSettled(
          slice.map((mediaPath) =>
            fetch(
              `${getNestApiBaseUrl()}/api/admin/question-media?path=${encodeURIComponent(mediaPath)}`,
              {
                method: "DELETE",
                headers: { Authorization: `Bearer ${token}` },
                cache: "no-store",
                signal: AbortSignal.timeout(5_000),
              },
            ),
          ),
        );
      }
    }
  }
}

export async function persistImportBatches(
  candidateRows: ImportRow[],
  skipped: ImportResult[],
  totalRows: number,
  token: string,
  send: StreamSender,
): Promise<ImportResult[]> {
  const importedResults: ImportResult[] = [];
  const sendProgress = (currentMsg?: string) => {
    const results = [...skipped, ...importedResults];
    send({
      type: "progress",
      stage: "persisting",
      message:
        currentMsg ||
        `Verified & persisted ${results.length} of ${totalRows} questions...`,
      total: totalRows,
      processed: results.length,
      imported: results.filter((item) => item.status === "imported").length,
      skipped: results.filter((item) => item.status === "skipped").length,
      failed: results.filter((item) => item.status === "failed").length,
    });
  };

  sendProgress("Verifying questions against database...");

  const BATCH_SIZE = 100;
  for (let i = 0; i < candidateRows.length; i += BATCH_SIZE) {
    const batch = candidateRows.slice(i, i + BATCH_SIZE);
    const startRow = batch[0].rowNumber;
    const endRow = batch[batch.length - 1].rowNumber;
    sendProgress(`Validating & saving rows ${startRow}–${endRow}...`);

    const batchResponse = await getNestApiClient().request<{
      total: number;
      imported: number;
      skipped: number;
      failed: number;
      results: ImportResult[];
    }>("/api/admin/questions/import", {
      method: "POST",
      accessToken: token,
      body: {
        rows: batch.map((row) => ({
          rowNumber: row.rowNumber,
          data: row.mappedData,
        })),
      },
      cache: "no-store",
      timeoutMs: 90_000,
    });
    importedResults.push(...batchResponse.results);
    sendProgress();
  }

  return [...skipped, ...importedResults].sort(
    (left, right) => left.row - right.row,
  );
}
