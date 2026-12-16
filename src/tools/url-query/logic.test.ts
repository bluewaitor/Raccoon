import { describe, expect, it } from 'vitest';
import { formatQuery, MAX_QUERY_ROWS, MAX_SOURCE_LENGTH, parseQuery, queryLimit } from './logic';

describe('URL query editor', () => {
  it('keeps the original URL, duplicate keys, empty names and values, flag, and fragment', () => {
    const original = 'https://EXAMPLE.com:443/a%20b?tag=a&tag=b&=value&empty=&flag&&#A?x=%2f';
    const source = parseQuery(original);
    expect(source.params.map(({ name, value }) => [name, value])).toEqual([
      ['tag', 'a'], ['tag', 'b'], ['', 'value'], ['empty', ''], ['flag', ''], ['', ''], ['', ''],
    ]);
    expect(formatQuery(source, source.params)).toBe(original);
  });

  it('decodes form encoding and only encodes changed text, without double encoding', () => {
    const source = parseQuery('/search%2F?q=%E5%8E%A6%E9%97%A8+test&next=a%20b&x=%252F#raw%23');
    expect(source.params.map((row) => row.value)).toEqual(['厦门 test', 'a b', '%2F']);
    source.params[0]!.value = 'a+b & c=100%';
    expect(formatQuery(source, source.params)).toBe('/search%2F?q=a%2Bb+%26+c%3D100%25&next=a%20b&x=%252F#raw%23');
  });

  it('handles fragment-only URL, query-only input, and bare queries without changing their style', () => {
    for (const [input, expected] of [
      ['/docs#part?still-fragment', '/docs?new=a+b#part?still-fragment'],
      ['#section', '?new=a+b#section'],
      ['?one=1#section', '?one=1&new=a+b#section'],
      ['one=1&two=2#section', 'one=1&two=2&new=a+b#section'],
      ['/dir/name=value', '/dir/name=value?new=a+b'],
    ]) {
      const source = parseQuery(input!);
      expect(formatQuery(source, [...source.params, { name: 'new', value: 'a b' }])).toBe(expected);
    }
  });

  it('keeps unusual input rather than throwing on malformed percent or UTF-8 sequences', () => {
    const input = '/docs?odd=%ZZ%80&good=x#x';
    const source = parseQuery(input);
    expect(source.hasMalformedEncoding).toBe(true);
    expect(source.params[0]?.value).toContain('%ZZ');
    expect(formatQuery(source, source.params)).toBe(input);
    source.params[1]!.value = 'ok';
    expect(formatQuery(source, source.params)).toBe('/docs?odd=%ZZ%80&good=ok#x');
  });

  it('removes an emptied query but preserves an original standalone question mark', () => {
    const parsed = parseQuery('/docs?a=1#x');
    expect(formatQuery(parsed, [])).toBe('/docs#x');
    expect(formatQuery(parseQuery('/docs?#x'), [])).toBe('/docs?#x');
    expect(formatQuery(parsed, [{ name: '', value: '' }])).toBe('/docs?=#x');
  });

  it('counts only query rows for the safety limit and rejects an oversized source', () => {
    expect(queryLimit('/docs#' + '&'.repeat(MAX_QUERY_ROWS + 10))).toBeNull();
    expect(queryLimit('?' + 'a=1&'.repeat(MAX_QUERY_ROWS))).toBe('rows');
    expect(queryLimit('x'.repeat(MAX_SOURCE_LENGTH + 1))).toBe('length');
  });

  it('inserts equals for edited flags and preserves untouched raw components', () => {
    const source = parseQuery('?%66lag&key=old');
    source.params[0]!.value = '✓';
    source.params[1]!.name = 'new';
    expect(formatQuery(source, source.params)).toBe('?%66lag=%E2%9C%93&new=old');
  });
});
