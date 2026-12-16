import { describe, expect, it } from 'vitest';
import { findDatasets, findFields, makeTsv, MAX_ROWS, readField } from './logic';

describe('JSON field extraction', () => {
  it('finds root and nested arrays and discovers scalar paths across records', () => {
    const root = [ { id: 2, profile: { city: '厦门' }, tags: ['first'] }, { id: 3, profile: { name: 'Jun' }, note: null } ];
    const { datasets } = findDatasets(root);
    expect(datasets.map((row) => row.label)).toEqual(['$']);
    expect(findFields(datasets[0]).fields.map((row) => row.label)).toEqual([
      'id', 'profile.city', 'tags[0]', 'profile.name', 'note',
    ]);
    const nested = findDatasets({ 'a.b': [{ child: [{ id: 1 }] }], empty: [] });
    expect(nested.datasets.map((row) => row.label)).toEqual(['$["a.b"]', '$["a.b"][0].child', '$.empty']);
  });

  it('distinguishes malformed-looking property names, null and missing values', () => {
    const data = JSON.parse('[{"profile.city":null,"profile":{"city":"outside"},"__proto__":{"x":7}},{}, {"profile":[{"city":8}]}]');
    const { datasets } = findDatasets(data);
    const fields = findFields(datasets[0]).fields;
    expect(fields.map((field) => field.label)).toEqual(['["profile.city"]', 'profile.city', '__proto__.x', 'profile[0].city']);
    expect(readField(data[0], ['profile.city'])).toBeNull();
    expect(readField(data[1], ['profile.city'])).toBeUndefined();
    expect(readField(data[1], ['__proto__', 'x'])).toBeUndefined();
    expect(readField(data[2], ['profile', 0, 'city'])).toBe(8);
    expect(readField(data[0], ['profile', 'city'])).toBe('outside');
  });

  it('escapes tab, quote, and newline cells and neutralizes formulas without changing negative numbers', () => {
    const data = [{ name: '厦门\t"第一行"\r\n第二行', note: ' \t=2+2', balance: -92.25, misc: null }, { name: '＝5', note: '\rtest', balance: 0 }];
    const { datasets } = findDatasets(data);
    const fields = findFields(datasets[0]).fields;
    expect(makeTsv(datasets[0]!, fields)).toBe(
      'name\tnote\tbalance\tmisc\r\n"厦门\t""第一行""\r\n第二行"\t"\' \t=2+2"\t-92.25\tnull\r\n\'＝5\t"\'\rtest"\t0\t',
    );
  });

  it('protects long or zero-padded textual IDs and flags unsafe numeric input', () => {
    const { datasets } = findDatasets(JSON.parse('[{"id":"12345678901234567890","account":"000123","number":9007199254740993,"small":7}]'));
    const { fields, unsafeNumber } = findFields(datasets[0]);
    expect(unsafeNumber).toBe(true);
    expect(makeTsv(datasets[0]!, fields)).toBe("id\taccount\tnumber\tsmall\r\n'12345678901234567890\t'000123\t'9007199254740992\t7");
  });

  it('caps exported rows and the field scan at the same boundary', () => {
    const { datasets } = findDatasets(Array.from({ length: MAX_ROWS + 1 }, (_, index) => index === MAX_ROWS ? { extra: index } : { id: index }));
    const fields = findFields(datasets[0]).fields;
    expect(fields.map((field) => field.label)).toEqual(['id']);
    expect(makeTsv(datasets[0]!, fields).split('\r\n')).toHaveLength(MAX_ROWS + 1);
  });
});
