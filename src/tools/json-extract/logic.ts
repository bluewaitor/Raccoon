export const MAX_INPUT = 1_000_000;
export const MAX_ARRAYS = 40;
export const MAX_ROWS = 1_000;
export const MAX_FIELDS = 150;
export const MAX_SELECTED = 24;
export const PREVIEW_ROWS = 12;
const MAX_DEPTH = 24;
const MAX_NODES = 45_000;

export type Path = Array<string | number>;
export type JsonScalar = string | number | boolean | null;
export interface Dataset { label: string; values: unknown[] }
export interface Field { label: string; path: Path }

function object(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function scalar(value: unknown): value is JsonScalar {
  return value === null || typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number';
}

function pathLabel(path: Path, root: boolean) {
  return path.reduce<string>((label, part) => {
    if (typeof part === 'number') return label + '[' + part + ']';
    if (/^[A-Za-z_$][\w$]*$/.test(part)) return label ? label + '.' + part : part;
    return label + '[' + JSON.stringify(part) + ']';
  }, root ? '$' : '');
}

function walk(root: unknown, visit: (value: unknown, path: Path) => boolean | void) {
  let visited = 0;
  let truncated = false;
  const path: Path = [];

  function traverse(value: unknown): boolean {
    if (visited++ >= MAX_NODES || visit(value, path) === false) return false;
    const entries: ReadonlyArray<readonly [string | number, unknown]> = Array.isArray(value)
      ? Object.entries(value).map(([key, entry]) => [Number(key), entry] as const)
      : object(value) ? Object.entries(value) : [];
    if (entries.length && path.length >= MAX_DEPTH) {
      truncated = true;
      return true;
    }
    for (const [key, child] of entries) {
      path.push(key);
      if (!traverse(child)) return false;
      path.pop();
    }
    return true;
  }

  return !traverse(root) || truncated;
}

export function findDatasets(root: unknown) {
  const datasets: Dataset[] = [];
  const truncated = walk(root, (value, path) => {
    if (!Array.isArray(value) || (value.length > 0 && !value.some(object))) return;
    if (datasets.length >= MAX_ARRAYS) return false;
    datasets.push({ label: pathLabel(path, true), values: value });
  });
  return { datasets, truncated };
}

export function findFields(dataset: Dataset | undefined) {
  if (!dataset) return { fields: [] as Field[], truncated: false, unsafeNumber: false };

  const fields: Field[] = [];
  const seen = new Set<string>();
  let unsafeNumber = false;
  const truncated = walk(dataset.values.slice(0, MAX_ROWS), (value, path) => {
    if (path.length < 2 || !scalar(value)) return;
    if (typeof value === 'number' && (!Number.isFinite(value) || (Number.isInteger(value) && !Number.isSafeInteger(value)))) {
      unsafeNumber = true;
    }
    const relative = path.slice(1);
    const label = pathLabel(relative, false);
    if (seen.has(label)) return;
    if (fields.length >= MAX_FIELDS) return false;
    seen.add(label);
    fields.push({ label, path: relative });
  });
  return { fields, truncated, unsafeNumber };
}

export function readField(record: unknown, path: Path): JsonScalar | undefined {
  let value = record;
  for (const part of path) {
    if (typeof part === 'number') {
      if (!Array.isArray(value)) return undefined;
      value = value[part];
    } else {
      if (!object(value) || !Object.prototype.hasOwnProperty.call(value, part)) return undefined;
      value = value[part];
    }
  }
  return scalar(value) ? value : undefined;
}

function spreadsheetValue(value: JsonScalar | undefined) {
  if (value === undefined) return '';
  if (typeof value === 'number') {
    const text = String(value);
    const mantissa = text.split('e')[0]!.replace(/[-+.]/g, '').replace(/^0+/, '');
    return mantissa.length > 15 || !Number.isFinite(value) ? "'" + text : text;
  }
  if (typeof value !== 'string') return String(value);

  // Preserve normal numeric cells, but do not give untrusted strings a
  // formula prefix or let Excel turn textual identifiers into numbers.
  const effectiveStart = value.trimStart().normalize('NFKC');
  return /^[\t\r\n]/.test(value) || /^[=+\-@\u2212]/.test(effectiveStart) || /^0\d+$|^\d{16,}$/.test(value)
    ? "'" + value
    : value;
}

function quote(cell: string) {
  return /[\t\r\n"]/.test(cell) ? '"' + cell.replace(/"/g, '""') + '"' : cell;
}

export function makeTsv(dataset: Dataset, fields: Field[]) {
  if (!fields.length) return '';
  const rows = [fields.map((field) => quote(spreadsheetValue(field.label))).join('\t')];
  for (const record of dataset.values.slice(0, MAX_ROWS)) {
    rows.push(fields.map((field) => quote(spreadsheetValue(readField(record, field.path)))).join('\t'));
  }
  return rows.join('\r\n');
}
