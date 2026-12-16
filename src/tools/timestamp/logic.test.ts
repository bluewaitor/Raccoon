import { describe, it, expect } from 'vitest';
import { parseTimestamp, nowTimestamp } from './logic';

const mockT = (key: string) => `[${key}]`;

describe('parseTimestamp', () => {
  it('parses Unix epoch in seconds', () => {
    const result = parseTimestamp('1700000000');
    expect(result).not.toHaveProperty('error');
    if (!('error' in result)) {
      expect(result.unix).toBe(1700000000);
      expect(result.iso).toBe('2023-11-14T22:13:20.000Z');
    }
  });

  it('parses Unix epoch in milliseconds', () => {
    const result = parseTimestamp('1700000000000');
    expect(result).not.toHaveProperty('error');
    if (!('error' in result)) {
      expect(result.unix).toBe(1700000000);
    }
  });

  it('parses negative epoch (pre-1970)', () => {
    const result = parseTimestamp('-1000000000');
    expect(result).not.toHaveProperty('error');
    if (!('error' in result)) {
      expect(result.unix).toBe(-1000000000);
      expect(result.iso).toContain('1938');
    }
  });

  it('parses ISO 8601 string', () => {
    const result = parseTimestamp('2024-01-01T00:00:00Z');
    expect(result).not.toHaveProperty('error');
    if (!('error' in result)) {
      expect(result.iso).toBe('2024-01-01T00:00:00.000Z');
    }
  });

  it('parses human-readable date string', () => {
    const result = parseTimestamp('January 1, 2024');
    expect(result).not.toHaveProperty('error');
  });

  it('returns error for unrecognizable input', () => {
    const result = parseTimestamp('not a date');
    expect(result).toHaveProperty('error');
  });

  it('returns error for empty input', () => {
    const result = parseTimestamp('');
    expect(result).toHaveProperty('error');
  });

  it('returns error for empty whitespace', () => {
    const result = parseTimestamp('   ');
    expect(result).toHaveProperty('error');
  });

  it('includes relative time', () => {
    const result = parseTimestamp('1700000000');
    if (!('error' in result)) {
      expect(result.relative).toMatch(/timestamp\.ago|timestamp\.fromNow/);
    }
  });

  it('handles future timestamps', () => {
    const future = Math.floor(Date.now() / 1000) + 3600;
    const result = parseTimestamp(String(future));
    if (!('error' in result)) {
      expect(result.relative).toContain('timestamp.fromNow');
    }
  });
});

describe('nowTimestamp', () => {
  it('returns current timestamp', () => {
    const before = Math.floor(Date.now() / 1000);
    const result = nowTimestamp();
    const after = Math.floor(Date.now() / 1000);
    expect(result.unix).toBeGreaterThanOrEqual(before);
    expect(result.unix).toBeLessThanOrEqual(after);
    expect(result.iso).toBeTruthy();
    expect(result.rfc).toBeTruthy();
  });
});

describe('parseTimestamp with t function', () => {
  it('uses t for empty error', () => {
    const result = parseTimestamp('', mockT);
    expect(result).toEqual({ error: '[timestamp.error.empty]' });
  });

  it('uses t for unrecognized input', () => {
    const result = parseTimestamp('not a date', mockT);
    expect(result).toEqual({ error: '[timestamp.error.unrecognized]' });
  });

  it('uses t for relative time with past timestamp', () => {
    const result = parseTimestamp('1700000000', mockT);
    if (!('error' in result)) {
      expect(result.relative).toContain('[timestamp.ago]');
    }
  });

  it('uses t for seconds unit in relative time', () => {
    const secondsAgo = Math.floor(Date.now() / 1000) - 30;
    const result = parseTimestamp(String(secondsAgo), mockT);
    if (!('error' in result)) {
      expect(result.relative).toContain('[timestamp.secondsShort]');
    }
  });

  it('uses t for minutes unit in relative time', () => {
    const minutesAgo = Math.floor(Date.now() / 1000) - 120;
    const result = parseTimestamp(String(minutesAgo), mockT);
    if (!('error' in result)) {
      expect(result.relative).toContain('[timestamp.minutesShort]');
    }
  });

  it('uses t for hours unit in relative time', () => {
    const hoursAgo = Math.floor(Date.now() / 1000) - 7200;
    const result = parseTimestamp(String(hoursAgo), mockT);
    if (!('error' in result)) {
      expect(result.relative).toContain('[timestamp.hoursShort]');
    }
  });

  it('uses t for months unit in relative time', () => {
    // ~400 days ago to get into months range
    const monthsAgo = Math.floor(Date.now() / 1000) - 400 * 86400;
    const result = parseTimestamp(String(monthsAgo), mockT);
    if (!('error' in result)) {
      expect(result.relative).toContain('[timestamp.monthsShort]');
    }
  });

  it('returns error for extremely large epoch', () => {
    const result = parseTimestamp('999999999999999999999999999', mockT);
    expect(result).toHaveProperty('error');
  });
});

describe('nowTimestamp with t function', () => {
  it('uses t for justNow', () => {
    const result = nowTimestamp(mockT);
    expect(result.relative).toBe('[timestamp.justNow]');
  });
});

describe('timestamp unit, time zone, and conversion precision', () => {
  it('recognizes milliseconds and reports the unit', () => {
    expect(parseTimestamp('1700000000123')).toMatchObject({
      unit: 'milliseconds', unix: 1700000000, milliseconds: 1700000000123, iso: '2023-11-14T22:13:20.123Z',
    });
    expect(parseTimestamp('1700000000')).toMatchObject({ unit: 'seconds', milliseconds: 1700000000000 });
  });

  it('allows overriding the auto unit for early and short values', () => {
    expect(parseTimestamp('1234')).toMatchObject({ milliseconds: 1234000 });
    expect(parseTimestamp('1234', mockT, { unit: 'milliseconds' })).toMatchObject({
      unit: 'milliseconds', milliseconds: 1234, iso: '1970-01-01T00:00:01.234Z',
    });
    expect(parseTimestamp('10000000000', mockT, { unit: 'seconds' })).toMatchObject({ milliseconds: 10_000_000_000_000 });
  });

  it('keeps the fractional instant and floors Unix seconds before the epoch', () => {
    expect(parseTimestamp('-0.001')).toMatchObject({ unix: -1, milliseconds: -1, iso: '1969-12-31T23:59:59.999Z' });
    expect(parseTimestamp('1700000000.125')).toMatchObject({ milliseconds: 1700000000125 });
  });

  it('respects an explicit offset independently of the selected input zone', () => {
    for (const zone of ['local', 'utc'] as const) {
      expect(parseTimestamp('2024-01-01T08:30:45.125+08:00', mockT, { inputTimeZone: zone }))
        .toMatchObject({ iso: '2024-01-01T00:30:45.125Z' });
      expect(parseTimestamp('2024-01-01T08:30:45-0330', mockT, { inputTimeZone: zone }))
        .toMatchObject({ iso: '2024-01-01T12:00:45.000Z' });
    }
  });

  it('interprets a naive date using the selected UTC or browser-local time zone', () => {
    expect(parseTimestamp('2024-01-02 03:04:05.120', mockT, { inputTimeZone: 'utc' }))
      .toMatchObject({ iso: '2024-01-02T03:04:05.120Z' });
    expect(parseTimestamp('2024-01-02T03:04:05.120', mockT, { inputTimeZone: 'local' }))
      .toMatchObject({
        milliseconds: new Date(2024, 0, 2, 3, 4, 5, 120).getTime(),
        local: expect.stringMatching(/^2024-01-02T03:04:05\.120[+-]\d{2}:\d{2}$/),
        zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
  });

  it('allows a copiable local ISO value to round-trip to the same instant', () => {
    const result = parseTimestamp('1700000000123');
    if ('error' in result) throw new Error(result.error);
    expect(parseTimestamp(result.local)).toMatchObject({ milliseconds: 1700000000123 });
  });

  it('handles leap days and does not silently roll impossible calendar or offset values over', () => {
    expect(parseTimestamp('2024-02-29', mockT, { inputTimeZone: 'utc' })).toMatchObject({
      iso: '2024-02-29T00:00:00.000Z',
    });
    for (const value of ['2023-02-29', '2024-04-31', '2024-13-01', '2024-01-01T24:01:00Z', '2024-01-01T12:00:60Z', '2024-01-01T12:00+24:00', '2024-01-01T12:00-01:60', '0x20']) {
      expect(parseTimestamp(value), value).toHaveProperty('error');
    }
  });

  it('keeps years before 0100 and yields a complete live-clock snapshot', () => {
    expect(parseTimestamp('0020-01-01T00:00Z')).toMatchObject({ iso: '0020-01-01T00:00:00.000Z' });
    expect(nowTimestamp(mockT, 1700000000123)).toMatchObject({
      iso: '2023-11-14T22:13:20.123Z', milliseconds: 1700000000123, unix: 1700000000,
      offset: expect.stringMatching(/^UTC[+-]\d{2}:\d{2}$/),
    });
  });
});
