import { parseTimestamp } from '../timestamp/logic';

type Unit = 'seconds' | 'milliseconds';
type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Path = { parent: Path; label: string; length: number } | null;
type Item = { path: Path; value: Json; hint?: TimeHint };
type TimeHint = Unit | 'auto';

export type TimeMatch = {
  path: string;
  original: number | string;
} & (
  | { kind: 'date-only'; calendarDate: string }
  | {
    kind: Unit | 'date-time';
    local: string;
    offset: string;
    utc: string;
    unixMilliseconds: number;
    assumedUtc: boolean;
  }
);

export const JSON_TIME_LIMITS = { characters: 1_000_000, nodes: 20_000, matches: 500, path: 2_000 } as const;

type ScanResult =
  | { error: 'empty' | 'invalid' | 'size' }
  | { matches: TimeMatch[]; timezone: string; truncated: boolean };

const calendar = /^\d{4}-\d{2}-\d{2}$/;
const isoTime = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})?$/i;
const explicitZone = /(?:Z|[+-]\d{2}:?\d{2})$/i;
const decimal = /^-?(?:0|[1-9]\d*)(?:\.\d{1,3})?$/;
const identifier = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

function timeHint(key: string): TimeHint | undefined {
  const normalized = key.toLowerCase().replace(/[_ -]/g, '');
  const unit = normalized.match(/(?:milliseconds|millis|msecs|ms|seconds|secs|sec|s)$/);
  const core = unit ? normalized.slice(0, -unit[0].length) : normalized;
  const isTimeKey = (name: string) =>
    /^(?:timestamp|epoch|unixtime|time|date|datetime|unixtimestamp|ts)$/.test(name) ||
    /^(?:created|create|creation|updated|update|modified|modify|modification|deleted|delete|deletion|start|started|end|ended|finish|finished|scheduled|schedule|expired|expires|expiry|expiration|published|publish|recorded|record|processed|paid|received|sent|event|due|lastseen|lastmodified|login|loggedin|logout|loggedout|issued|validfrom|validto)(?:at|time|date|datetime|timestamp)?$/.test(name);
  if (isTimeKey(normalized) || /^(?:timestamps|times|dates|createdats|eventtimes)$/.test(normalized)) return 'auto';
  if (unit && isTimeKey(core)) return /^(?:milliseconds|millis|msecs|ms)$/.test(unit[0]) ? 'milliseconds' : 'seconds';
  return undefined;
}

function pathString(path: Path) {
  const parts: string[] = [];
  for (let p = path; p; p = p.parent) parts.push(p.label);
  return '$' + parts.reverse().join('');
}

function appendPath(parent: Path, label: string): Path {
  return { parent, label, length: (parent?.length ?? 1) + label.length };
}

function *children(item: Item): Generator<Item> {
  if (Array.isArray(item.value)) {
    for (let i = 0; i < item.value.length; i++) {
      yield { path: appendPath(item.path, '[' + i + ']'), value: item.value[i]!, hint: item.hint };
    }
  } else if (item.value !== null && typeof item.value === 'object') {
    for (const key of Object.keys(item.value)) {
      yield {
        path: appendPath(item.path, identifier.test(key) ? '.' + key : '[' + JSON.stringify(key) + ']'),
        value: item.value[key]!,
        hint: timeHint(key),
      };
    }
  }
}

function inspect(item: Item): TimeMatch | null {
  const { value, hint } = item;
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).trim();
  if (typeof value === 'string' && calendar.test(text)) {
    if ('error' in parseTimestamp(text, undefined, { inputTimeZone: 'utc' })) return null;
    return { path: pathString(item.path), original: value, kind: 'date-only', calendarDate: text };
  }
  if (typeof value === 'string' && isoTime.test(text)) {
    const result = parseTimestamp(text, undefined, { inputTimeZone: 'utc' });
    if ('error' in result) return null;
    return {
      path: pathString(item.path), original: value, kind: 'date-time',
      local: result.local, offset: result.offset, utc: result.iso, unixMilliseconds: result.milliseconds,
      assumedUtc: !explicitZone.test(text),
    };
  }

  if (!hint || !decimal.test(text)) return null;
  const n = Number(text);
  if (!Number.isFinite(n) || Math.abs(n) > Number.MAX_SAFE_INTEGER) return null;
  const absolute = Math.abs(n);
  // Untagged units use common epoch magnitudes. This excludes e.g.
  // YYYYMMDD, counters, sort keys and tiny sentinel numbers even on time fields.
  const unit = hint !== 'auto' ? hint
    : absolute >= 1e8 && absolute < 1e10 ? 'seconds'
      : absolute >= 1e11 && absolute < 1e14 ? 'milliseconds' : undefined;
  if (!unit || (unit === 'milliseconds' && !Number.isInteger(n))) return null;
  const result = parseTimestamp(text, undefined, { unit });
  if ('error' in result) return null;
  return {
    path: pathString(item.path), original: value, kind: unit,
    local: result.local, offset: result.offset, utc: result.iso, unixMilliseconds: result.milliseconds,
    assumedUtc: false,
  };
}

export function inspectJsonTime(input: string): ScanResult {
  if (input.length > JSON_TIME_LIMITS.characters) return { error: 'size' };
  if (!input.trim()) return { error: 'empty' };
  let root: Json;
  try {
    root = JSON.parse(input) as Json;
  } catch {
    return { error: 'invalid' };
  }

  const matches: TimeMatch[] = [];
  const stack: Iterator<Item>[] = [[{ path: null, value: root }][Symbol.iterator]()];
  let scanned = 0;
  let truncated = false;
  while (stack.length) {
    const next = stack[stack.length - 1]!.next();
    if (next.done) {
      stack.pop();
      continue;
    }
    const item = next.value;
    if (++scanned > JSON_TIME_LIMITS.nodes) {
      truncated = true;
      break;
    }
    // Avoid repeatedly materializing a long shared path for every matching
    // descendant. The bound also keeps individual rows usable on small screens.
    if ((item.path?.length ?? 1) > JSON_TIME_LIMITS.path) {
      truncated = true;
      continue;
    }
    const match = inspect(item);
    if (match) {
      if (matches.length >= JSON_TIME_LIMITS.matches) {
        truncated = true;
        break;
      }
      matches.push(match);
    }
    if (item.value !== null && typeof item.value === 'object') stack.push(children(item));
  }

  return { matches, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC', truncated };
}
