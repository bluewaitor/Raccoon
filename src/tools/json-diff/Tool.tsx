import { useId, useState, type FormEvent } from 'react';
import { useT } from '../../i18n/context';
import type { TranslationKey } from '../../i18n/types';
import { compareJson, JsonDiffLimitError, type JsonDifference, type JsonValue } from './logic';

const PAGE_SIZE = 50;
const INPUT_LIMIT = 500_000;
const MAX_DEPTH = 100;
const PATH_BUDGET = 2_000_000;
const secondary = 'rounded-md border border-surface-3 bg-surface-2 px-3 py-2 text-sm text-text-primary hover:bg-surface-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent';
const exampleBefore: JsonValue = { data: { items: [{ id: 1 }, { id: 2 }, { id: 3, status: 'pending' }], legacy: true } };
const exampleAfter: JsonValue = { data: { items: [{ id: 1 }, { id: 2 }, { status: 'done', id: 3 }], total: 3 } };
const kinds = ['added', 'removed', 'changed'] as const;
const badge = {
  added: 'bg-surface-2 text-[var(--success)]',
  removed: 'bg-error-bg text-error',
  changed: 'bg-accent-muted text-accent',
} as const;

type ParseResult = { ok: true; value: JsonValue } | { ok: false; error: TranslationKey };

function parseInput(source: string): ParseResult {
  if (source.length > INPUT_LIMIT) return { ok: false, error: 'jsonDiff.tooLarge' };
  if (!source.trim()) return { ok: false, error: 'jsonDiff.emptyInput' };
  let value: JsonValue;
  try {
    value = JSON.parse(source);
  } catch {
    return { ok: false, error: 'jsonDiff.invalid' };
  }
  // Prevent extremely deep inputs from creating impractical paths or previews.
  const pending: [JsonValue, number][] = [[value, 0]];
  while (pending.length) {
    const [node, depth] = pending.pop()!;
    if (depth > MAX_DEPTH) return { ok: false, error: 'jsonDiff.tooDeep' };
    if (typeof node === 'number' && (!Number.isFinite(node) || (Number.isInteger(node) && !Number.isSafeInteger(node)))) {
      return { ok: false, error: 'jsonDiff.unsafeNumber' };
    }
    if (node && typeof node === 'object') {
      for (const child of Object.values(node)) pending.push([child, depth + 1]);
    }
  }
  return { ok: true, value };
}

export default function JsonDiffTool() {
  const { t } = useT();
  const baseId = useId();
  const [input, setInput] = useState<[string, string]>(['', '']);
  const [errors, setErrors] = useState<[TranslationKey | null, TranslationKey | null]>([null, null]);
  const [result, setResult] = useState<JsonDifference[] | null>(null);
  const [exceedsBudget, setExceedsBudget] = useState(false);
  const [filter, setFilter] = useState<'all' | JsonDifference['kind']>('all');
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [copyStatus, setCopyStatus] = useState<{ path: string; ok: boolean } | null>(null);
  const labels = [t('jsonDiff.before'), t('jsonDiff.after')];
  const filtered = result?.filter((entry) => filter === 'all' || entry.kind === filter) ?? [];
  const counts = { added: 0, removed: 0, changed: 0 };
  for (const entry of result ?? []) counts[entry.kind]++;

  function resetResult() {
    setResult(null);
    setExceedsBudget(false);
    setFilter('all');
    setVisible(PAGE_SIZE);
    setCopyStatus(null);
  }

  function edit(side: number, value: string) {
    setInput(side === 0 ? [value, input[1]] : [input[0], value]);
    setErrors([null, null]);
    resetResult();
  }

  function compare(event: FormEvent) {
    event.preventDefault();
    resetResult();
    const left = parseInput(input[0]);
    const right = parseInput(input[1]);
    setErrors([left.ok ? null : left.error, right.ok ? null : right.error]);
    if (!left.ok || !right.ok) return;
    try {
      setResult(compareJson(left.value, right.value, PATH_BUDGET));
    } catch (err) {
      if (!(err instanceof JsonDiffLimitError)) throw err;
      setExceedsBudget(true);
    }
  }

  function loadExample() {
    resetResult();
    setInput([JSON.stringify(exampleBefore, null, 2), JSON.stringify(exampleAfter, null, 2)]);
    setErrors([null, null]);
    setResult(compareJson(exampleBefore, exampleAfter));
  }

  async function copy(path: string) {
    try {
      await navigator.clipboard.writeText(path);
      setCopyStatus({ path, ok: true });
    } catch {
      setCopyStatus({ path, ok: false });
    }
  }

  return (
    <>
      <p className="mb-4 text-sm text-text-muted">{t('jsonDiff.rules')}</p>
      <form onSubmit={compare}>
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          {labels.map((label, side) => {
            const id = `${baseId}-${side}`;
            const error = errors[side];
            return (
              <div key={id} className="min-w-0 rounded-xl border border-surface-2 bg-surface-1">
                <label htmlFor={id} className="block border-b border-surface-2 px-4 py-3 text-sm font-semibold text-text-primary">{label}</label>
                <textarea
                  id={id}
                  value={input[side]}
                  onChange={(event) => edit(side, event.currentTarget.value)}
                  spellCheck={false}
                  autoComplete="off"
                  placeholder={t('jsonDiff.placeholder')}
                  aria-invalid={!!error}
                  aria-describedby={error ? `${id}-error` : undefined}
                  className="block min-h-[190px] w-full resize-y rounded-b-xl bg-transparent p-4 font-mono text-[13px] leading-relaxed text-text-primary placeholder:text-text-dim focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                />
                {error && <p id={`${id}-error`} role="alert" className="border-t border-surface-2 px-4 py-3 text-sm text-error">{t(error)}</p>}
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="submit" className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">{t('jsonDiff.compare')}</button>
          <button className={secondary} type="button" onClick={loadExample}>{t('jsonDiff.example')}</button>
          <button className={secondary} type="button" onClick={() => { setInput(['', '']); setErrors([null, null]); resetResult(); }}>{t('common.clear')}</button>
        </div>
      </form>

      <section className="mt-6 min-w-0" aria-labelledby={`${baseId}-title`}>
        <h2 id={`${baseId}-title`} className="text-base font-semibold text-text-primary">{t('jsonDiff.results')}</h2>
        {exceedsBudget ? (
          <p role="alert" className="mt-2 rounded-xl bg-error-bg p-4 text-sm text-error">{t('jsonDiff.resultTooLarge')}</p>
        ) : result === null ? (
          <p className="mt-2 text-sm text-text-muted">{t('jsonDiff.start')}</p>
        ) : result.length === 0 ? (
          <p className="mt-2 rounded-xl border border-surface-2 bg-surface-1 p-4 text-sm text-text-primary" role="status">{t('jsonDiff.equal')}</p>
        ) : (
          <>
            <div className="mt-3 flex flex-wrap items-center gap-2" aria-label={t('jsonDiff.filter')} role="group">
              {(['all', ...kinds] as const).map((kind) => (
                <button
                  className={`${secondary} ${filter === kind ? 'border-accent font-semibold text-accent' : ''}`}
                  key={kind}
                  type="button"
                  aria-pressed={filter === kind}
                  onClick={() => { setFilter(kind); setVisible(PAGE_SIZE); setCopyStatus(null); }}
                >
                  {t(`jsonDiff.${kind}`)} · {kind === 'all' ? result.length : counts[kind]}
                </button>
              ))}
            </div>
            <p role="status" className="mt-3 text-xs text-text-muted">
              {t('jsonDiff.showing', { shown: String(Math.min(visible, filtered.length)), total: String(filtered.length) })}
            </p>
            <ul className="mt-3 space-y-3">
              {filtered.slice(0, visible).map((entry) => (
                <li key={entry.path} className="min-w-0 overflow-hidden rounded-xl border border-surface-2 bg-surface-1">
                  <div className="flex flex-wrap items-center gap-2 border-b border-surface-2 p-3 sm:px-4">
                    <span className={`shrink-0 rounded px-2 py-1 text-xs font-semibold ${badge[entry.kind]}`}>{t(`jsonDiff.${entry.kind}`)}</span>
                    <code className="min-w-0 flex-1 whitespace-pre-wrap break-all text-[13px] text-text-primary">{entry.path}</code>
                    <button
                      type="button"
                      className={secondary}
                      aria-label={t('jsonDiff.copyPathNamed', { path: entry.path })}
                      onClick={() => void copy(entry.path)}
                    >
                      {copyStatus?.path === entry.path && copyStatus.ok ? t('common.copied') : t('jsonDiff.copyPath')}
                    </button>
                    {copyStatus?.path === entry.path && (
                      <span role="status" className={copyStatus.ok ? 'sr-only' : 'w-full text-xs text-error'}>{t(copyStatus.ok ? 'common.copied' : 'jsonDiff.copyFailed')}</span>
                    )}
                  </div>
                  <div className="grid min-w-0 grid-cols-2 divide-x divide-surface-2">
                    {[entry.before, entry.after].map((value, side) => (
                      <div key={side} className={`min-w-0 p-3 sm:px-4 ${side === 0 && entry.kind !== 'added' ? 'bg-error-bg' : side === 1 && entry.kind !== 'removed' ? 'bg-accent-muted' : ''}`}>
                        <p className="mb-1 text-xs font-medium text-text-muted">{labels[side]}</p>
                        {value === undefined
                          ? <span className="text-sm text-text-muted">{t('jsonDiff.missing')}</span>
                          : <pre className="max-h-[220px] overflow-auto whitespace-pre-wrap break-all font-mono text-[13px] leading-relaxed text-text-primary">{JSON.stringify(value, null, 2)}</pre>}
                      </div>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
            {filtered.length > visible && <button type="button" className={`${secondary} mt-4`} onClick={() => setVisible(visible + PAGE_SIZE)}>{t('jsonDiff.more')}</button>}
          </>
        )}
      </section>
    </>
  );
}
