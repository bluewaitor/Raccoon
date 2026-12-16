import { describe, expect, it } from 'vitest';
import { cleanLines, DEFAULT_LINE_OPTIONS as defaults } from './logic';

describe('cleanLines', () => {
  it('handles CRLF, CR and LF, and keeps the first occurrence in input order', () => {
    expect(cleanLines(' a\r\nb\ra\n    \n中', defaults, 'zh-CN')).toEqual({
      text: 'a\nb\n中', inputLines: 5, outputLines: 3, skippedEmpty: 1, skippedDuplicate: 1,
    });
  });
  it('can ignore case without losing the spelling of the first occurrence', () => {
    expect(cleanLines('Apple\napple\nAPPLE\nPear', { ...defaults, ignoreCase: true }, 'en').text).toBe('Apple\nPear');
    expect(cleanLines('A\na', { ...defaults, ignoreCase: true, dedupe: false }, 'en').text).toBe('A\na');
  });
  it('sorts numeric suffixes naturally in both directions', () => {
    expect(cleanLines('item10\nitem2\nitem1', { ...defaults, sort: 'asc' }, 'en').text).toBe('item1\nitem2\nitem10');
    expect(cleanLines('item10\nitem2\nitem1', { ...defaults, sort: 'desc' }, 'en').text).toBe('item10\nitem2\nitem1');
  });
  it('preserves intentional whitespace when cleanup is disabled', () => {
    expect(cleanLines(' x\n x\n  ', { ...defaults, trim: false, dedupe: false, skipEmpty: false }, 'en').text).toBe(' x\n x\n  ');
    expect(cleanLines('', defaults, 'en').inputLines).toBe(0);
  });
});
