import { describe, expect, it } from 'vitest';
import { compareJson, JsonDiffLimitError, type JsonValue } from './logic';

describe('compareJson', () => {
  it('ignores object key order, including objects inside arrays', () => {
    expect(compareJson({ values: [{ x: 1, y: 2 }], enabled: true }, {
      enabled: true, values: [{ y: 2, x: 1 }],
    })).toEqual([]);
  });

  it('compares primitive values at the root without coercion', () => {
    expect(compareJson(1, '1')).toEqual([{ path: '$', kind: 'changed', before: 1, after: '1' }]);
    expect(compareJson(false, null)).toEqual([{ path: '$', kind: 'changed', before: false, after: null }]);
    expect(compareJson(null, null)).toEqual([]);
    expect(compareJson(-0, 0)).toEqual([]);
  });

  it('reports additions, removals and nested changes with their affected values', () => {
    expect(compareJson(
      { user: { name: 'Alex', nickname: null, score: 0 }, active: true },
      { user: { name: 'Sam', score: 0, joined: false }, active: true },
    )).toEqual([
      { path: '$.user.name', kind: 'changed', before: 'Alex', after: 'Sam' },
      { path: '$.user.nickname', kind: 'removed', before: null },
      { path: '$.user.joined', kind: 'added', after: false },
    ]);
  });

  it('compares arrays positionally and accounts for trailing additions and removals', () => {
    expect(compareJson([1, { x: 2 }, 'removed'], [2, { x: 3 }])).toEqual([
      { path: '$[0]', kind: 'changed', before: 1, after: 2 },
      { path: '$[1].x', kind: 'changed', before: 2, after: 3 },
      { path: '$[2]', kind: 'removed', before: 'removed' },
    ]);
    expect(compareJson([1], [1, null, 0])).toEqual([
      { path: '$[1]', kind: 'added', after: null },
      { path: '$[2]', kind: 'added', after: 0 },
    ]);
    expect(compareJson([1, 2], [2, 1])).toHaveLength(2);
  });

  it('uses one record for replaced types and for added or removed subtrees', () => {
    expect(compareJson(
      { switch: { a: 1 }, old: { children: [{ x: 2 }] } },
      { switch: [2], new: { children: [{ x: 3 }] } },
    )).toEqual([
      { path: '$.switch', kind: 'changed', before: { a: 1 }, after: [2] },
      { path: '$.old', kind: 'removed', before: { children: [{ x: 2 }] } },
      { path: '$.new', kind: 'added', after: { children: [{ x: 3 }] } },
    ]);
  });

  it('quotes unusual property names without conflating indexes, dots or quotes', () => {
    expect(compareJson(
      { 'a.b': { '0': { 'line\n"quote"': 1 } }, '': 2, plain: [1] },
      { 'a.b': { '0': { 'line\n"quote"': 4 } }, '': 3, plain: [2] },
    ).map(diff => diff.path)).toEqual([
      '$["a.b"]["0"]["line\\n\\"quote\\""]', '$[""]', '$.plain[0]',
    ]);
  });

  it('compares prototype-like keys as own JSON properties', () => {
    const previous = JSON.parse('{"__proto__":{"x":1},"hasOwnProperty":true}') as JsonValue;
    const next = JSON.parse('{"__proto__":{"x":2},"constructor":null}') as JsonValue;
    expect(compareJson(previous, next)).toEqual([
      { path: '$.__proto__.x', kind: 'changed', before: 1, after: 2 },
      { path: '$.hasOwnProperty', kind: 'removed', before: true },
      { path: '$.constructor', kind: 'added', after: null },
    ]);
  });

  it('handles deeply nested JSON without recursive calls', () => {
    let before: JsonValue = 1;
    let after: JsonValue = 2;
    for (let depth = 0; depth < 12000; depth++) {
      before = [before];
      after = [after];
    }
    expect(compareJson(before, after)).toEqual([
      { path: '$' + '[0]'.repeat(12000), kind: 'changed', before: 1, after: 2 },
    ]);
  });
});

it('can bound the total size of returned paths', () => {
  expect(() => compareJson({ abc: { x: 1, y: 1 } }, { abc: { x: 2, y: 2 } }, 12))
    .toThrow(JsonDiffLimitError);
});
