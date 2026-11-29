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
): Promise<void> {
  const occupiedImageCells = new Set<string>();
  const IMAGE_CONCURRENCY = 4;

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

        let imageUrl: string | null = null;
        try {
          const upload = await fetch(
            `${getNestApiBaseUrl()}/api/admin/question-media`,
            {
              method: "POST",
              headers: { Authorization: `Bearer ${token}` },
              body: form,
              cache: "no-store",
              signal: AbortSignal.timeout(4000),
            },
          );
          if (upload.ok) {
            const uploaded = (await upload.json().catch(() => ({}))) as {
              url?: string;
            };
            if (uploaded?.url) imageUrl = uploaded.url;
          }
        } catch {
          // Fall back to local storage
        }

        if (!imageUrl) {
          try {
            const fs = await import("node:fs/promises");
            const path = await import("node:path");
            const crypto = await import("node:crypto");
            const year = new Date().getUTCFullYear();
            const filename = `import-${Date.now()}-${crypto.randomUUID()}.${uploadImage.extension}`;
            const uploadDir = path.join(
              process.cwd(),
              "public",
              "uploads",
              "question-media",
              String(year),
            );
            await fs.mkdir(uploadDir, { recursive: true });
            await fs.writeFile(
              path.join(uploadDir, filename),
              Buffer.from(uploadImage.bytes),
            );
            imageUrl = `/uploads/question-media/${year}/${filename}`;
          } catch {
            imageUrl = `data:${uploadImage.mimeType};base64,${Buffer.from(uploadImage.bytes).toString("base64")}`;
          }
        }

        record[image.columnName] = imageUrl;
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

  const BATCH_SIZE = 4;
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
