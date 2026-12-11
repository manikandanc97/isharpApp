import { downloadBlob } from "./download";
import { QUESTION_HEADERS } from "./question-import";
import { sanitizeSpreadsheetText } from "./spreadsheet-sanitize";
import type { Question } from "@/components/question-bank/types";

export async function exportQuestionsToExcel(
  questions: Question[],
  fileName = "i-sharp-questions-export.xlsx"
) {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "I-SHARP Academy";
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet("Questions");

  // Add header row
  const headerRow = worksheet.addRow([...QUESTION_HEADERS]);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0E387A" }, // I-Sharp brand blue
  };
  headerRow.height = 24;

  // Add each question
  questions.forEach((q) => {
    const optA = q.options.find((o) => o.label === "A" || o.label === "1");
    const optB = q.options.find((o) => o.label === "B" || o.label === "2");
    const optC = q.options.find((o) => o.label === "C" || o.label === "3");
    const optD = q.options.find((o) => o.label === "D" || o.label === "4");

    const correctLabels: string[] = [];
    q.options.forEach((o, i) => {
      if (o.isCorrect) {
        correctLabels.push(String(i + 1));
      }
    });

    const row = [
      sanitizeSpreadsheetText(q.externalId),
      sanitizeSpreadsheetText(q.courseSubject?.course?.code || "NEET"),
      sanitizeSpreadsheetText(q.courseSubject?.subject?.code || "PHYSICS"),
      sanitizeSpreadsheetText(q.chapter?.title || ""),
      sanitizeSpreadsheetText(q.type || "SINGLE_CORRECT"),
      sanitizeSpreadsheetText(q.difficulty || "MEDIUM"),
      sanitizeSpreadsheetText(q.textTa || ""),
      sanitizeSpreadsheetText(q.textEn || ""),
      sanitizeSpreadsheetText(q.questionImageUrl || ""),
      sanitizeSpreadsheetText(optA?.textTa || ""),
      sanitizeSpreadsheetText(optA?.textEn || ""),
      sanitizeSpreadsheetText(optA?.imageUrl || ""),
      sanitizeSpreadsheetText(optB?.textTa || ""),
      sanitizeSpreadsheetText(optB?.textEn || ""),
      sanitizeSpreadsheetText(optB?.imageUrl || ""),
      sanitizeSpreadsheetText(optC?.textTa || ""),
      sanitizeSpreadsheetText(optC?.textEn || ""),
      sanitizeSpreadsheetText(optC?.imageUrl || ""),
      sanitizeSpreadsheetText(optD?.textTa || ""),
      sanitizeSpreadsheetText(optD?.textEn || ""),
      sanitizeSpreadsheetText(optD?.imageUrl || ""),
      correctLabels.join(","),
      sanitizeSpreadsheetText(q.numericalAnswer || ""),
      sanitizeSpreadsheetText(q.solutionTa || ""),
      sanitizeSpreadsheetText(q.solutionEn || ""),
      sanitizeSpreadsheetText(q.solutionImageUrl || ""),
      q.correctMarks ?? 4,
      q.negativeMarks ?? 1,
      sanitizeSpreadsheetText(q.source || ""),
    ];

    worksheet.addRow(row);
  });

  // Auto-fit column widths
  worksheet.columns.forEach((col) => {
    col.width = 18;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  downloadBlob(blob, fileName);
}
