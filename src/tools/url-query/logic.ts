export interface QueryParam {
  name: string;
  value: string;
  original?: {
    name: string;
    value: string;
    rawName: string;
    rawValue: string;
    hadEquals: boolean;
  };
}

export interface QuerySource {
  base: string;
  hash: string;
  style: 'none' | 'marked' | 'bare';
  explicitEmptyQuery: boolean;
  hasMalformedEncoding: boolean;
  params: QueryParam[];
}

function decode(raw: string) {
  // Starting with a literal name prevents a leading "?" in the value from
  // acquiring URLSearchParams' special leading-question-mark behavior.
  return new URLSearchParams('value=' + raw).get('value') ?? '';
}

function malformed(raw: string) {
  try {
    decodeURIComponent(raw.replace(/\+/g, ' '));
    return false;
  } catch {
    return true;
  }
}

function encode(value: string) {
  return new URLSearchParams([['x', value]]).toString().slice(2);
}

export const MAX_SOURCE_LENGTH = 32_768;
export const MAX_QUERY_ROWS = 200;

function splitSource(source: string) {
  const text = source.trim();
  const hashAt = text.indexOf('#');
  const beforeHash = hashAt < 0 ? text : text.slice(0, hashAt);
  const hash = hashAt < 0 ? '' : text.slice(hashAt);
  const questionAt = beforeHash.indexOf('?');

  // A naked key=value string is accepted as a query, but a leading slash,
  // scheme, or a slash in its first key makes it an explicit path instead.
  const isBare = questionAt < 0 && /^[^:/?&=]*=/.test(beforeHash);
  const style = questionAt >= 0 ? 'marked' : isBare ? 'bare' : 'none';
  const base = questionAt >= 0 ? beforeHash.slice(0, questionAt) : isBare ? '' : beforeHash;
  const query = questionAt >= 0 ? beforeHash.slice(questionAt + 1) : isBare ? beforeHash : '';
  return { base, hash, style, query } as const;
}

export function queryLimit(source: string): 'length' | 'rows' | null {
  if (source.length > MAX_SOURCE_LENGTH) return 'length';
  const { query } = splitSource(source);
  let rows = 1;
  for (const character of query) {
    if (character === '&' && ++rows > MAX_QUERY_ROWS) return 'rows';
  }
  return null;
}

export function parseQuery(source: string): QuerySource {
  const { base, hash, style, query } = splitSource(source);
  let hasMalformedEncoding = false;
  const params = query === '' ? [] : query.split('&').map((segment): QueryParam => {
    const equalsAt = segment.indexOf('=');
    const rawName = equalsAt === -1 ? segment : segment.slice(0, equalsAt);
    const rawValue = equalsAt === -1 ? '' : segment.slice(equalsAt + 1);
    const name = decode(rawName);
    const value = decode(rawValue);
    hasMalformedEncoding ||= malformed(rawName) || malformed(rawValue);
    return { name, value, original: { name, value, rawName, rawValue, hadEquals: equalsAt >= 0 } };
  });

  return { base, hash, style, explicitEmptyQuery: style === 'marked' && query === '', hasMalformedEncoding, params };
}

export function formatQuery(source: QuerySource, params: ReadonlyArray<QueryParam>): string {
  if (params.length === 0) return source.base + (source.explicitEmptyQuery ? '?' : '') + source.hash;

  const query = params.map(({ name, value, original }) => {
    const rawName = original?.name === name ? original.rawName : encode(name);
    const rawValue = original?.value === value ? original.rawValue : encode(value);
    if (original && !original.hadEquals && original.name === name && original.value === value) return rawName;
    return rawName + '=' + rawValue;
  }).join('&');

  return source.base + (source.style === 'bare' ? '' : '?') + query + source.hash;
}
