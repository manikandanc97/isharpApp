import { describe, expect, it } from 'vitest';
import { escapeCsvCell, sanitizeSpreadsheetText } from './spreadsheet-sanitize';

describe('spreadsheet export sanitization', () => {
  it('neutralizes formula-injection prefixes in strings', () => {
    expect(sanitizeSpreadsheetText('=CMD|"/C calc"!A0')).toBe("'=CMD|\"/C calc\"!A0");
    expect(sanitizeSpreadsheetText('+SUM(A1:A2)')).toBe("'+SUM(A1:A2)");
    expect(sanitizeSpreadsheetText('-1+1')).toBe("'-1+1");
    expect(sanitizeSpreadsheetText('@SUM(1,1)')).toBe("'@SUM(1,1)");
    expect(sanitizeSpreadsheetText('  =1+1')).toBe("'  =1+1");
    expect(sanitizeSpreadsheetText('\t=1+1')).toBe("'\t=1+1");
  });

  it('preserves normal question text, negative numbers, math, multiline text, and escapes CSV quotes safely', () => {
    expect(sanitizeSpreadsheetText('Find the velocity of a 2 kg block.')).toBe(
      'Find the velocity of a 2 kg block.',
    );
    expect(sanitizeSpreadsheetText('Find x if x + y = 10')).toBe('Find x if x + y = 10');
    expect(sanitizeSpreadsheetText('Line 1\nLine 2')).toBe('Line 1\nLine 2');
    expect(escapeCsvCell(-5)).toBe('"-5"');
    expect(escapeCsvCell(-3.14)).toBe('"-3.14"');
    expect(escapeCsvCell('-1+1')).toBe('"\'-1+1"');
    expect(escapeCsvCell('=1+1')).toBe('"\'=1+1"');
    expect(escapeCsvCell('He said "hello"')).toBe('"He said ""hello"""');
  });
});
