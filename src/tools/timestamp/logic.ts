import type { TranslationKey } from '../../i18n/types';

export type TimestampUnit = 'auto' | 'seconds' | 'milliseconds';
export type InputTimeZone = 'local' | 'utc';
type ResolvedUnit = Exclude<TimestampUnit, 'auto'>;
type TFn = (key: TranslationKey) => string;
type TimestampKey = Extract<TranslationKey, `timestamp.${string}`>;
const identity: TFn = key => key;

export interface TimestampResult {
  unix: number;
  milliseconds: number;
  iso: string;
  rfc: string;
  local: string;
  zone: string;
  offset: string;
  relative: string;
  unit?: ResolvedUnit;
}

export type ParseResult = TimestampResult | { error: string };

export interface TimestampOptions {
  unit?: TimestampUnit;
  inputTimeZone?: InputTimeZone;
}

const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const isoLike = /^(\d{4}|[+-]\d{6})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(Z|[+-]\d{2}:?\d{2})?)?$/i;

export function relativeTimestamp(milliseconds: number, t: TFn = identity, now = Date.now()): string {
  const diff = now - milliseconds;
  const abs = Math.abs(diff);
  if (abs < 1000) return t('timestamp.justNow');
  const units: [number, TimestampKey][] = [
    [2_629_746_000, 'timestamp.monthsShort'],
    [86_400_000, 'timestamp.daysShort'],
    [3_600_000, 'timestamp.hoursShort'],
    [60_000, 'timestamp.minutesShort'],
    [1000, 'timestamp.secondsShort'],
  ];
  const [base, key] = units.find(([base]) => abs >= base) ?? units[4]!;
  return `${Math.floor(abs / base)}${t(key)} ${t(diff > 0 ? 'timestamp.ago' : 'timestamp.fromNow')}`;
}

function formatLocal(date: Date) {
  const pad = (value: number, width = 2) => String(value).padStart(width, '0');
  const year = date.getFullYear();
  const yearText = year >= 0 && year < 10000 ? pad(year, 4) : `${year < 0 ? '-' : '+'}${pad(Math.abs(year), 6)}`;
  const offset = -date.getTimezoneOffset();
  const offsetText = `${offset < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`;
  const local = `${yearText}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}${offsetText}`;
  return { local, offset: `UTC${offsetText}`, zone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC' };
}

function formatResult(date: Date, relative: string, unit?: ResolvedUnit): TimestampResult {
  return {
    unix: Math.floor(date.getTime() / 1000),
    milliseconds: date.getTime(),
    iso: date.toISOString(),
    rfc: date.toUTCString(),
    ...formatLocal(date),
    relative,
    ...(unit && { unit }),
  };
}

function parseIsoDate(match: RegExpMatchArray, zone: InputTimeZone): Date | 'invalidLocal' | null {
  const [, y, mo, d, h = '00', min = '00', s = '00', fraction = '', suffix] = match;
  const year = Number(y), month = Number(mo) - 1, day = Number(d);
  const hour = Number(h), minute = Number(min), second = Number(s);
  const ms = Number(fraction.slice(0, 3).padEnd(3, '0'));
  const wall = new Date(0);
  wall.setUTCFullYear(year, month, day);
  wall.setUTCHours(hour, minute, second, ms);
  if (wall.getUTCFullYear() !== year || wall.getUTCMonth() !== month || wall.getUTCDate() !== day ||
      wall.getUTCHours() !== hour || wall.getUTCMinutes() !== minute || wall.getUTCSeconds() !== second) return null;

  if (suffix && suffix.toUpperCase() !== 'Z') {
    const raw = suffix.slice(1).replace(':', '');
    const hours = Number(raw.slice(0, 2)), mins = Number(raw.slice(2));
    if (hours >= 24 || mins >= 60) return null;
    const offset = (hours * 60 + mins) * (suffix.startsWith('-') ? -1 : 1);
    return new Date(wall.getTime() - offset * 60_000);
  }
  if (suffix || zone === 'utc') return wall;

  // setFullYear avoids Date's special treatment of years 0–99. JS chooses the
  // first instant of an overlapping wall time; gaps are detected instead of shifted.
  const local = new Date(0);
  local.setFullYear(year, month, day);
  local.setHours(hour, minute, second, ms);
  if (local.getFullYear() !== year || local.getMonth() !== month || local.getDate() !== day ||
      local.getHours() !== hour || local.getMinutes() !== minute) return 'invalidLocal';
  return local;
}

export function parseTimestamp(input: string, t: TFn = identity, options: TimestampOptions = {}): ParseResult {
  const value = input.trim();
  if (!value) return { error: t('timestamp.error.empty') };

  let date: Date | null;
  let unit: ResolvedUnit | undefined;
  if (numeric.test(value)) {
    const n = Number(value);
    unit = options.unit === 'milliseconds' || options.unit === 'seconds'
      ? options.unit
      : Math.abs(n) >= 10_000_000_000 ? 'milliseconds' : 'seconds';
    // Decimal seconds produced by the editor have at most three decimal
    // places. Round those products to avoid losing a millisecond to IEEE 754.
    const exactDecimal = /^[+-]?(?:\d+(?:\.\d{0,3})?|\.\d{1,3})$/.test(value);
    const milliseconds = n * 1000;
    date = new Date(unit === 'milliseconds' ? n : exactDecimal ? Math.round(milliseconds) : milliseconds);
  } else {
    const zone = options.inputTimeZone ?? 'local';
    const match = value.match(isoLike);
    if (match) {
      const parsed = parseIsoDate(match, zone);
      if (parsed === 'invalidLocal') return { error: t('timestamp.error.invalidLocal') };
      date = parsed;
    } else if (/^[+-]?\d{4,6}(?:-\d+){1,2}(?:[^a-z]|$)/i.test(value) || /^0(?:x|b|o)/i.test(value)) {
      // Don't let an invalid ISO-like value fall through to browsers' permissive parsers.
      date = null;
    } else {
      // Keep the original tool's convenient parsing of e.g. "January 1, 2024".
      // Its browser-dependent interpretation is not changed by the ISO input-zone selector.
      const legacy = new Date(value);
      date = Number.isNaN(legacy.getTime()) ? null : legacy;
    }
  }

  if (!date) return { error: t('timestamp.error.unrecognized') };
  if (Number.isNaN(date.getTime())) return { error: t('timestamp.error.outOfRange') };
  return formatResult(date, relativeTimestamp(date.getTime(), t), unit);
}

export function timestampEditorValue(milliseconds: number, unit: TimestampUnit): string {
  if (unit === 'milliseconds' || (unit === 'auto' && Math.abs(milliseconds) >= 10_000_000_000)) {
    return String(milliseconds);
  }
  const absolute = Math.abs(milliseconds);
  const whole = Math.floor(absolute / 1000);
  const fractional = absolute % 1000;
  return `${milliseconds < 0 ? '-' : ''}${whole}${fractional ? '.' + String(fractional).padStart(3, '0').replace(/0+$/, '') : ''}`;
}

export function nowTimestamp(t: TFn = identity, now = Date.now()): TimestampResult {
  return formatResult(new Date(now), t('timestamp.justNow'));
}
