const FORMULA_TRIGGER_PATTERN = /^[\s\u0000-\u001f]*[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection in untrusted string cells
 * while preserving numbers and safe text.
 */
export function sanitizeSpreadsheetText(value: string): string {
  if (!value) return '';
  if (FORMULA_TRIGGER_PATTERN.test(value)) {
    return `'${value}`;
  }
  return value;
}

export function escapeCsvCell(value: unknown): string {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? `"${value}"` : '""';
  }
  let str = '';
  if (value === null || value === undefined) {
    str = '';
  } else if (typeof value === 'string' || typeof value === 'boolean') {
    str = String(value);
  } else {
    str = JSON.stringify(value) ?? '';
  }
  const safe = sanitizeSpreadsheetText(str);
  return `"${safe.replace(/"/g, '""')}"`;
}
