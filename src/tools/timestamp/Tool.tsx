import { useEffect, useId, useMemo, useState } from 'react';
import { Explanation, InputPanel, OutputPanel, ToolLayout } from '../../components/ToolLayout';
import { useT } from '../../i18n/context';
import { nowTimestamp, parseTimestamp, relativeTimestamp, timestampEditorValue, type InputTimeZone, type TimestampUnit } from './logic';

const control = 'rounded-md border border-surface-2 bg-surface-0 px-2.5 py-2 text-[13px] text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent';
const action = 'rounded-md px-2 py-1 text-xs text-text-secondary bg-surface-2 hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent';

interface ValueRowProps {
  label: string;
  value: string | number;
  copyLabel?: string;
  buttonText?: string;
  onCopy?: () => void;
  detail?: string;
}

function ValueRow({ label, value, detail, copyLabel, buttonText, onCopy }: ValueRowProps) {
  return (
    <div className="relative min-w-0 py-2.5">
      <dt className="text-xs font-medium text-text-muted">{label}</dt>
      {detail && <dd className="mt-0.5 text-xs text-text-muted break-all">{detail}</dd>}
      <dd className="mt-1 flex items-start justify-between gap-2">
        <code className="min-w-0 break-all font-mono text-[13px] leading-relaxed text-text-primary">{value}</code>
        {onCopy && (
          <button type="button" onClick={onCopy} aria-label={copyLabel} className={`${action} shrink-0 min-w-[3rem]`}>
            {buttonText}
          </button>
        )}
      </dd>
    </div>
  );
}

export default function TimestampTool() {
  const [draft, setDraft] = useState<{ field: 'timestamp' | 'date'; value: string }>({ field: 'timestamp', value: '' });
  const [unit, setUnit] = useState<TimestampUnit>('auto');
  const [inputTimeZone, setInputTimeZone] = useState<InputTimeZone>('local');
  const [now, setNow] = useState(Date.now);
  const [copyResult, setCopyResult] = useState<{ id: string; label: string; ok: boolean } | null>(null);
  const inputId = useId();
  const dateId = useId();
  const dateHelpId = useId();
  const clockId = useId();
  const { t } = useT();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function refreshClock() {
      clearTimeout(timer);
      if (document.hidden) return;
      const instant = Date.now();
      setNow(instant);
      // Reading the wall clock each tick and aligning to the next whole
      // second avoids accumulated drift and catches up after a suspended tab.
      timer = setTimeout(refreshClock, 1000 - (instant % 1000));
    }

    refreshClock();
    document.addEventListener('visibilitychange', refreshClock);
    window.addEventListener('focus', refreshClock);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refreshClock);
      window.removeEventListener('focus', refreshClock);
    };
  }, []);

  useEffect(() => {
    if (!copyResult) return;
    const id = setTimeout(() => setCopyResult(null), 1800);
    return () => clearTimeout(id);
  }, [copyResult]);

  const result = useMemo(() => {
    if (!draft.value.trim()) return null;
    const result = parseTimestamp(draft.value, t, { unit, inputTimeZone });
    // Pasting dates into the timestamp editor still works. The date editor, on
    // the other hand, must not treat a partially typed year as an epoch.
    return draft.field === 'date' && 'unit' in result
      ? { error: t('timestamp.error.unrecognized') }
      : result;
  }, [draft, t, unit, inputTimeZone]);
  const current = nowTimestamp(t, now);
  const error = result && 'error' in result ? result.error : null;
  const data = result && !('error' in result) ? result : null;
  const timestampValue = draft.field === 'timestamp' ? draft.value : data ? timestampEditorValue(data.milliseconds, unit) : '';
  const dateValue = draft.field === 'date' ? draft.value : data
    ? inputTimeZone === 'utc' ? data.iso.slice(0, -1) : data.local.slice(0, -6)
    : '';

  async function copy(id: string, label: string, value: string | number) {
    try {
      await navigator.clipboard.writeText(String(value));
      setCopyResult({ id, label, ok: true });
    } catch {
      setCopyResult({ id, label, ok: false });
    }
  }

  function row(id: string, label: string, value: string | number, detail?: string, clock = false) {
    const panel = clock ? t('timestamp.currentTime') : t('common.output');
    return <ValueRow
      label={label}
      value={value}
      detail={detail}
      copyLabel={`${t('common.copy')} · ${panel} · ${label}`}
      buttonText={copyResult?.id === id && copyResult.ok ? t('common.copied') : t('common.copy')}
      onCopy={() => void copy(id, label, value)}
    />;
  }

  function useNow() {
    const instant = Date.now();
    setNow(instant);
    setDraft({ field: 'timestamp', value: String(instant) });
    setUnit('milliseconds');
  }

  return (
    <>
      <section className="mb-4 rounded-xl border border-surface-2 bg-surface-1 px-4 py-3 sm:px-5" aria-labelledby={clockId}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id={clockId} className="text-sm font-semibold text-text-primary">{t('timestamp.currentTime')}</h3>
          <span className="break-all rounded-md bg-surface-2 px-2 py-1 text-xs text-text-muted">
            {t('timestamp.clockLocal')} · {current.zone} · {current.offset}
          </span>
        </div>
        <dl className="mt-1 grid gap-x-6 sm:grid-cols-2">
          {row('now-local', t('timestamp.localTime'), current.local, undefined, true)}
          {row('now-utc', t('timestamp.utcTime'), current.iso, undefined, true)}
          {row('now-seconds', t('timestamp.unixEpoch'), current.unix, undefined, true)}
          {row('now-ms', t('timestamp.unixMs'), current.milliseconds, undefined, true)}
        </dl>
      </section>
      <p className="mb-3 text-sm text-text-muted">{t('timestamp.editEither')}</p>
      <ToolLayout error={error}>
        <InputPanel label={t('timestamp.timestampEditor')} action={<button type="button" onClick={useNow} className={action}>{t('timestamp.now')}</button>}>
          <div className="space-y-4 p-4">
            <div>
              <label htmlFor={inputId} className="mb-1.5 block text-xs font-medium text-text-muted">{t('timestamp.inputLabel')}</label>
              <input
                id={inputId}
                value={timestampValue}
                onChange={e => setDraft({ field: 'timestamp', value: e.target.value })}
                placeholder={t('timestamp.placeholder')}
                className={`${control} w-full font-mono placeholder:text-text-dim`}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={error !== null && draft.field === 'timestamp'}
              />
            </div>
            <div>
              <label className="block min-w-0 text-xs font-medium text-text-muted">
                {t('timestamp.fieldUnit')}
                <select className={`${control} mt-1.5 w-full`} value={unit} onChange={e => setUnit(e.target.value as TimestampUnit)}>
                  <option value="auto">{t('timestamp.unitAuto')}</option>
                  <option value="seconds">{t('timestamp.unitSeconds')}</option>
                  <option value="milliseconds">{t('timestamp.unitMilliseconds')}</option>
                </select>
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={action} onClick={() => { setUnit('auto'); setDraft({ field: 'timestamp', value: '1700000000123' }); }}>{t('timestamp.sampleTimestamp')}</button>
            </div>
          </div>
        </InputPanel>
        <OutputPanel label={t('timestamp.dateEditor')}>
          <div className="space-y-4 p-4">
            <div>
              <label htmlFor={dateId} className="mb-1.5 block text-xs font-medium text-text-muted">{t('timestamp.dateInput')}</label>
              <input id={dateId}
                value={dateValue}
                onChange={e => setDraft({ field: 'date', value: e.target.value })}
                placeholder={t('timestamp.datePlaceholder')}
                className={`${control} w-full font-mono placeholder:text-text-dim`}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={error !== null && draft.field === 'date'}
                aria-describedby={dateHelpId}
              />
              <p id={dateHelpId} className="mt-1.5 text-xs text-text-muted break-words">{inputTimeZone === 'local'
                ? `${t('timestamp.clockLocal')} · ${current.zone}`
                : t('timestamp.utcTime')}</p>
            </div>
            <label className="block min-w-0 text-xs font-medium text-text-muted">
              {t('timestamp.fieldZone')}
              <select className={`${control} mt-1.5 w-full`} value={inputTimeZone} onChange={e => setInputTimeZone(e.target.value as InputTimeZone)}>
                <option value="local">{t('timestamp.inputLocal')}</option>
                <option value="utc">{t('timestamp.inputUtc')}</option>
              </select>
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={action} onClick={() => setDraft({ field: 'date', value: '2026-12-16T19:09:00+08:00' })}>{t('timestamp.sampleDate')}</button>
            </div>
          </div>
        </OutputPanel>
      </ToolLayout>
      <div className="mb-4">
        <OutputPanel label={t('common.output')}>
          <div className="p-4">
            {(data?.unit || !data) && <p className="text-xs text-text-muted">{data?.unit
              ? t('timestamp.detected', { unit: t(data.unit === 'milliseconds' ? 'timestamp.unitMilliseconds' : 'timestamp.unitSeconds') })
              : t('timestamp.pasteToSee')}</p>}
            {data && (
              <dl className="grid gap-x-8 sm:grid-cols-2">
                {row('local', t('timestamp.localTime'), data.local, `${data.zone} · ${data.offset}`)}
                {row('iso', t('timestamp.iso8601'), data.iso)}
                {row('seconds', t('timestamp.unixEpoch'), data.unix)}
                {row('milliseconds', t('timestamp.unixMs'), data.milliseconds)}
                {row('rfc', t('timestamp.rfc2822'), data.rfc)}
                <ValueRow label={t('timestamp.relative')} value={relativeTimestamp(data.milliseconds, t, now)} />
              </dl>
            )}
          </div>
        </OutputPanel>
      </div>
      <p className={copyResult && !copyResult.ok ? 'mb-2 text-xs text-error' : 'sr-only'} role="status">{copyResult
        ? copyResult.ok ? `${t('common.copied')} · ${copyResult.label}` : t('timestamp.copyFailed')
        : null}</p>
      <Explanation title={t('common.whatDoesThisDo')}>
        <p className="text-[13px] leading-relaxed text-text-muted">{t('timestamp.explanation')}</p>
        <ul className="mt-2 list-disc pl-5 text-[13px] leading-loose text-text-muted">
          <li>{t('timestamp.feature1')}</li>
          <li>{t('timestamp.feature2')}</li>
          <li>{t('timestamp.feature3')}</li>
        </ul>
      </Explanation>
    </>
  );
}
