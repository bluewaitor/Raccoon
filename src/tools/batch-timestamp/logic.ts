import { parseTimestamp, type TimestampUnit } from '../timestamp/logic';

export const BATCH_LIMITS = { characters: 200_000, rows: 500, line: 4_096 } as const;

type RowIssue = 'invalid' | 'lineTooLong';
type RowKind = Exclude<TimestampUnit, 'auto'> | 'iso';
type InputRow = { line: number; original: string };

export type BatchRow = InputRow & (
  | { issue: RowIssue }
  | {
    kind: RowKind;
    local: string;
    utc: string;
    seconds: number;
    milliseconds: number;
    assumedUtc: boolean;
  }
);

export type BatchResult =
  | { issue: 'inputTooLong' }
  | { rows: BatchRow[]; truncated: boolean; timezone: string };

const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const iso = /^(?:\d{4}|[+-]\d{6})-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i;
const includedZone = /(?:Z|[+-]\d{2}:?\d{2})$/i;

function convertRow(line: number, original: string, unit: TimestampUnit): BatchRow {
  const row = { line, original };
  if (original.length > BATCH_LIMITS.line) return { ...row, issue: 'lineTooLong' };
  const value = original.trim();
  const isNumber = numeric.test(value);
  if (!isNumber && !iso.test(value)) return { ...row, issue: 'invalid' };

  // The timestamp parser also accepts browser-dependent natural-language dates;
  // the ISO check above deliberately keeps those out of batch conversions.
  const parsed = parseTimestamp(value, undefined, { unit, inputTimeZone: 'utc' });
  if ('error' in parsed) return { ...row, issue: 'invalid' };
  return {
    ...row,
    kind: parsed.unit ?? 'iso',
    local: parsed.local,
    utc: parsed.iso,
    seconds: parsed.unix,
    milliseconds: parsed.milliseconds,
    assumedUtc: !isNumber && !includedZone.test(value),
  };
}

export function convertTimestampBatch(input: string, unit: TimestampUnit = 'auto'): BatchResult {
  if (input.length > BATCH_LIMITS.characters) return { issue: 'inputTooLong' };
  const rows: BatchRow[] = [];
  const lines = input.split(/\r\n|\n|\r/);
  let truncated = false;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    if (!line.trim()) continue;
    if (rows.length >= BATCH_LIMITS.rows) {
      truncated = true;
      break;
    }
    rows.push(convertRow(index + 1, line, unit));
  }
  return { rows, truncated, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC' };
}

export type BatchTsvLabels = {
  headers: readonly [string, string, string, string, string, string, string, string];
  kinds: Record<RowKind, string>;
  issues: Record<RowIssue, string>;
  assumedUtc: string;
};

function tsvCell(value: string | number): string {
  if (typeof value === 'number') return String(value);
  // Replacing table delimiters keeps every input line in one spreadsheet cell.
  // An apostrophe protects leading formula characters (also after whitespace/
  // invisible controls); a raw opening quote can be removed by TSV importers.
  const escaped = value.replace(/\t/g, '\\t').replace(/\r/g, '\\r').replace(/\n/g, '\\n');
  return /^[\s\p{Cc}\p{Cf}]*[=+\-@"＝＋－＠]/u.test(value) ? "'" + escaped : escaped;
}

export function batchToTsv(rows: readonly BatchRow[], labels: BatchTsvLabels): string {
  const table: (readonly (number | string)[])[] = [labels.headers];
  for (const row of rows) {
    if ('issue' in row) {
      table.push([row.line, row.original, '', '', '', '', '', labels.issues[row.issue]]);
    } else {
      table.push([
        row.line, row.original, labels.kinds[row.kind], row.local, row.utc,
        row.seconds, row.milliseconds, row.assumedUtc ? labels.assumedUtc : '',
      ]);
    }
  }
  return table.map(row => row.map(tsvCell).join('\t')).join('\n');
}
