import { describe, expect, it } from 'vitest';
import { inspectJsonTime, JSON_TIME_LIMITS } from './logic';

function scan(value: unknown) {
  const result = inspectJsonTime(JSON.stringify(value));
  if ('error' in result) throw new Error(result.error);
  return result;
}

describe('JSON time recognition', () => {
  it('finds the intended fields in nested JSON without converting the ID', () => {
    const { matches, timezone, truncated } = scan({
      id: 1700000000,
      created_at: 1700000000,
      items: [{ expiresAt: 1700000000123 }],
      date: '2026-12-16',
      when: '2026-12-16T19:09:27+08:00',
    });
    expect(matches).toMatchObject([
      { path: '$.created_at', kind: 'seconds', utc: '2023-11-14T22:13:20.000Z' },
      { path: '$.items[0].expiresAt', kind: 'milliseconds', utc: '2023-11-14T22:13:20.123Z' },
      { path: '$.date', kind: 'date-only', calendarDate: '2026-12-16' },
      { path: '$.when', kind: 'date-time', utc: '2026-12-16T11:09:27.000Z', assumedUtc: false },
    ]);
    expect(timezone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(matches[0]).toHaveProperty('offset', expect.stringMatching(/^UTC[+-]\d{2}:\d{2}$/));
    expect(matches[2]).not.toHaveProperty('utc');
    expect(truncated).toBe(false);
  });

  it('assumes UTC only for offset-less dates with a time, preserving the original strings', () => {
    expect(scan({ greeting: 'Monday', value: ' 2024-02-29 01:00:30.125 ', midnight: '2024-03-01T00:00Z' }).matches).toMatchObject([
      { path: '$.value', original: ' 2024-02-29 01:00:30.125 ', assumedUtc: true, utc: '2024-02-29T01:00:30.125Z' },
      { path: '$.midnight', assumedUtc: false, utc: '2024-03-01T00:00:00.000Z' },
    ]);
  });

  it('rejects fuzzy dates, impossible dates or offsets, unsafe numbers, and ordinary numeric keys', () => {
    expect(scan({
      empty: 'not a date', date: '2025-02-29', invalidDay: '2026-02-30T02:00:00Z',
      invalidOffset: '2026-12-16T19:09:27+24:00', invalidTime: '2026-12-16T25:00',
      timestamp: 'January 1, 2024', startTime: 42, created_at: 20261216,
      timestampMs: Number.MAX_SAFE_INTEGER + 1, id: 1700000000000, price: 1700000000,
      counter: '1700000000', timeTaken: 1700000000,
    }).matches).toEqual([]);
  });

  it('uses explicit units for small values and preserves precision', () => {
    expect(scan({
      startedAtMs: 40, unix_timestamp_seconds: '-1.001', endTime: '1700000000.125',
    }).matches).toMatchObject([
      { path: '$.startedAtMs', kind: 'milliseconds', unixMilliseconds: 40 },
      { path: '$.unix_timestamp_seconds', kind: 'seconds', unixMilliseconds: -1001 },
      { path: '$.endTime', kind: 'seconds', unixMilliseconds: 1700000000125 },
    ]);
  });

  it('supports ISO root strings and nested time arrays; numeric roots and ordinary arrays stay untouched', () => {
    expect(scan('2026-12-16').matches).toMatchObject([{ path: '$', kind: 'date-only' }]);
    expect(scan(1700000000000).matches).toEqual([]);
    expect(scan({
      'eventtimes': [1700000000, [1700000000123]],
      'not.a.time': [1700000000, '2024-06-01'],
      '__proto__name': '2026-12-16',
    }).matches).toMatchObject([
      { path: '$.eventtimes[0]', kind: 'seconds' },
      { path: '$.eventtimes[1][0]', kind: 'milliseconds' },
      { path: '$["not.a.time"][1]', kind: 'date-only' },
      { path: '$.__proto__name', kind: 'date-only' },
    ]);
  });

  it('handles API time-field variants and preserves high-precision source strings', () => {
    expect(scan({
      createTime: 1700000000, modifyTime: 1700000000123,
      delete_at: '2026-12-16T03:00:00.123456789Z',
    }).matches).toMatchObject([
      { path: '$.createTime', kind: 'seconds' },
      { path: '$.modifyTime', kind: 'milliseconds' },
      {
        path: '$.delete_at', kind: 'date-time', original: '2026-12-16T03:00:00.123456789Z',
        utc: '2026-12-16T03:00:00.123Z',
      },
    ]);
  });

  it('reports invalid, empty and oversized JSON without throwing', () => {
    expect(inspectJsonTime('  ')).toEqual({ error: 'empty' });
    expect(inspectJsonTime('{oops:42}')).toEqual({ error: 'invalid' });
    expect(inspectJsonTime(' '.repeat(JSON_TIME_LIMITS.characters + 1))).toEqual({ error: 'size' });
  });

  it('bounds results, visited nodes and long repeated display paths', () => {
    const matches = scan({ timestamps: Array(JSON_TIME_LIMITS.matches + 1).fill(1700000000) });
    expect(matches.matches).toHaveLength(JSON_TIME_LIMITS.matches);
    expect(matches.truncated).toBe(true);
    expect(scan(Array(JSON_TIME_LIMITS.nodes + 1).fill(0)).truncated).toBe(true);
    const long = scan({ ['a'.repeat(JSON_TIME_LIMITS.path)]: Array(700).fill('2026-12-16'), date: '2026-12-16' });
    expect(long.truncated).toBe(true);
    expect(long.matches).toMatchObject([{ path: '$.date' }]);
  });
});
