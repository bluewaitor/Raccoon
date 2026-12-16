import { describe, expect, it } from 'vitest';
import { BATCH_LIMITS, batchToTsv, convertTimestampBatch, type BatchTsvLabels } from './logic';

const labels: BatchTsvLabels = {
  headers: ['Line', 'Original', 'Type', 'Local', 'UTC', 'Seconds', 'Milliseconds', 'Note'],
  kinds: { seconds: 'sec', milliseconds: 'ms', iso: 'iso' },
  issues: { invalid: 'invalid', lineTooLong: 'too long' },
  assumedUtc: 'assumed UTC',
};

function convert(input: string, unit?: 'seconds' | 'milliseconds') {
  const batch = convertTimestampBatch(input, unit);
  if ('issue' in batch) throw new Error(batch.issue);
  return batch;
}

describe('batch timestamp conversion', () => {
  it('retains source line numbers, duplicates and mixed invalid rows', () => {
    const batch = convert('1700000000\r\n\r\n  impossible\r\n1700000000123\r1700000000\n');
    expect(batch.rows).toMatchObject([
      { line: 1, kind: 'seconds', utc: '2023-11-14T22:13:20.000Z', local: expect.stringMatching(/[+-]\d{2}:\d{2}$/) },
      { line: 3, original: '  impossible', issue: 'invalid' },
      { line: 4, kind: 'milliseconds', utc: '2023-11-14T22:13:20.123Z' },
      { line: 5, kind: 'seconds', utc: '2023-11-14T22:13:20.000Z' },
    ]);
    expect(batch.timezone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(batch.truncated).toBe(false);
  });

  it('applies the unit override to numeric values only and preserves negative fractional seconds', () => {
    expect(convert('1.001\n-0.001', 'seconds').rows).toMatchObject([
      { kind: 'seconds', milliseconds: 1001, utc: '1970-01-01T00:00:01.001Z' },
      { kind: 'seconds', seconds: -1, milliseconds: -1, utc: '1969-12-31T23:59:59.999Z' },
    ]);
    expect(convert('1001\n1970-01-01T00:00:00Z', 'milliseconds').rows).toMatchObject([
      { kind: 'milliseconds', milliseconds: 1001 },
      { kind: 'iso', milliseconds: 0, assumedUtc: false },
    ]);
  });

  it('interprets missing ISO offsets as UTC and rejects fuzzy or invalid dates', () => {
    expect(convert('2026-12-16\n2026-12-16T19:09:27+08:00\n2026-12-16 12:09:27.123456\n2026-02-30\nJan 1 2024').rows)
      .toMatchObject([
        { kind: 'iso', utc: '2026-12-16T00:00:00.000Z', assumedUtc: true },
        { kind: 'iso', utc: '2026-12-16T11:09:27.000Z', assumedUtc: false },
        { kind: 'iso', utc: '2026-12-16T12:09:27.123Z', assumedUtc: true },
        { issue: 'invalid' },
        { issue: 'invalid' },
      ]);
  });

  it('caps total input, individual lines and row limits independently', () => {
    expect(convertTimestampBatch('x'.repeat(BATCH_LIMITS.characters + 1))).toEqual({ issue: 'inputTooLong' });
    expect(convert('x'.repeat(BATCH_LIMITS.line + 1) + '\n1').rows).toMatchObject([
      { line: 1, issue: 'lineTooLong' }, { line: 2, milliseconds: 1000 },
    ]);
    expect(convert(Array(BATCH_LIMITS.rows + 1).fill('1').join('\n')))
      .toMatchObject({ truncated: true, rows: expect.any(Array) });
    expect(convert(Array(BATCH_LIMITS.rows + 1).fill('1').join('\n')).rows).toHaveLength(BATCH_LIMITS.rows);
  });

  it('exports fixed columns, retains failed rows, and neutralizes spreadsheet formulas', () => {
    const batch = convert('1700000000\n\t=1+1\n \u200b@sum(1)\n-12\n"+malformed"');
    const exported = batchToTsv(batch.rows, labels).split('\n').map(line => line.split('\t'));
    expect(exported).toHaveLength(6);
    expect(exported.every(row => row.length === 8)).toBe(true);
    expect(exported[1]?.slice(4)).toEqual(['2023-11-14T22:13:20.000Z', '1700000000', '1700000000000', '']);
    expect(exported[2]).toEqual(['2', "'\\t=1+1", '', '', '', '', '', 'invalid']);
    expect(exported[3]?.[1]).toBe("' \u200b@sum(1)");
    expect(exported[4]?.slice(5)).toEqual(['-12', '-12000', '']);
    expect(exported[5]?.[1]).toBe("'\"+malformed\"");
  });
});
