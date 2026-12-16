export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

export type JsonDifference = {
  path: string;
  kind: 'added' | 'removed' | 'changed';
  before?: JsonValue;
  after?: JsonValue;
};

export class JsonDiffLimitError extends Error {}

type JsonObject = { [key: string]: JsonValue };
type Path = { parent: Path; part: string } | null;
type WorkItem =
  | { kind: 'compare'; path: Path; before: JsonValue; after: JsonValue }
  | { kind: 'added'; path: Path; after: JsonValue }
  | { kind: 'removed'; path: Path; before: JsonValue };

const identifier = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

function keyPath(parent: Path, key: string): Path {
  return { parent, part: identifier.test(key) ? '.' + key : '[' + JSON.stringify(key) + ']' };
}

function pathText(path: Path): string {
  const pieces: string[] = [];
  for (let node: Path = path; node; node = node.parent) pieces.push(node.part);
  return '$' + pieces.reverse().join('');
}

function isObject(value: JsonValue): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function owns(value: JsonObject, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

export function compareJson(before: JsonValue, after: JsonValue, pathBudget = Infinity): JsonDifference[] {
  const diffs: JsonDifference[] = [];
  let pathLength = 0;
  function append(path: Path, difference: Omit<JsonDifference, 'path'>) {
    const text = pathText(path);
    pathLength += text.length;
    if (pathLength > pathBudget) throw new JsonDiffLimitError();
    diffs.push({ path: text, ...difference });
  }
  // Keep the traversal and path construction iterative for deeply nested input.
  const pending: WorkItem[] = [{ kind: 'compare', path: null, before, after }];

  while (pending.length) {
    const item = pending.pop()!;
    if (item.kind === 'added') {
      append(item.path, { kind: 'added', after: item.after });
      continue;
    }
    if (item.kind === 'removed') {
      append(item.path, { kind: 'removed', before: item.before });
      continue;
    }

    const { before: left, after: right, path } = item;
    if (left === right) continue;

    if (Array.isArray(left) && Array.isArray(right)) {
      for (let idx = Math.max(left.length, right.length) - 1; idx >= 0; idx--) {
        const child = { parent: path, part: '[' + idx + ']' };
        if (idx >= left.length) pending.push({ kind: 'added', path: child, after: right[idx]! });
        else if (idx >= right.length) pending.push({ kind: 'removed', path: child, before: left[idx]! });
        else pending.push({ kind: 'compare', path: child, before: left[idx]!, after: right[idx]! });
      }
    } else if (isObject(left) && isObject(right)) {
      // Reverse each push sequence so the LIFO stack visits existing keys in
      // original order, then new keys in the order shown in the second input.
      const rightKeys = Object.keys(right);
      for (let idx = rightKeys.length - 1; idx >= 0; idx--) {
        const key = rightKeys[idx]!;
        if (!owns(left, key)) pending.push({ kind: 'added', path: keyPath(path, key), after: right[key]! });
      }
      const leftKeys = Object.keys(left);
      for (let idx = leftKeys.length - 1; idx >= 0; idx--) {
        const key = leftKeys[idx]!;
        const child = keyPath(path, key);
        if (owns(right, key)) pending.push({ kind: 'compare', path: child, before: left[key]!, after: right[key]! });
        else pending.push({ kind: 'removed', path: child, before: left[key]! });
      }
    } else {
      append(path, { kind: 'changed', before: left, after: right });
    }
  }

  return diffs;
}
