import { useEffect, useId, useRef, useState } from 'react';
import { APPEARANCE_OPTIONS, readAppearance, saveAppearance, applyAppearance, type Appearance } from '../appearance';
import { useT } from '../i18n/context';

export function AppearanceSettings() {
  const { t } = useT();
  const [appearance, setAppearance] = useState(readAppearance);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    applyAppearance(appearance);
  }, [appearance]);

  function choose<Key extends keyof Appearance>(key: Key, value: Appearance[Key]) {
    const next = { ...appearance, [key]: value };
    saveAppearance(next);
    setAppearance(next);
  }

  return (
    <>
      <button
        type="button"
        ref={opener}
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-surface-3 bg-surface-1 text-text-secondary transition-colors hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
        aria-label={t('appearance.title')}
        title={t('appearance.title')}
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
          <path d="M4 7h6m4 0h6M4 17h10m4 0h2" />
          <circle cx="12" cy="7" r="2" />
          <circle cx="16" cy="17" r="2" />
        </svg>
      </button>
      <dialog
        ref={dialog}
        className="appearance-dialog w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-xl border border-surface-3 bg-surface-0 p-5 text-text-primary shadow-xl sm:p-6"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onClose={() => opener.current?.focus()}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) {
            dialog.current?.close();
          }
        }}
      >
        <h2 id={titleId} className="text-lg font-semibold">{t('appearance.title')}</h2>
        <p id={descriptionId} className="mt-1 text-sm text-text-muted">{t('appearance.description')}</p>
        <div className="mt-5 space-y-4">
          {(Object.keys(APPEARANCE_OPTIONS) as Array<keyof Appearance>).map((key) => (
            <fieldset key={key} className="min-w-0">
              <legend className="mb-2 text-sm font-medium">{t(`appearance.${key}`)}</legend>
              <div className="grid grid-cols-3 gap-2">
                {APPEARANCE_OPTIONS[key].map((value) => (
                  <label key={value} className="relative min-w-0">
                    <input
                      type="radio"
                      name={`appearance-${key}`}
                      className="peer sr-only"
                      checked={appearance[key] === value}
                      onChange={() => choose(key, value)}
                    />
                    <span className="flex min-h-10 cursor-pointer items-center justify-center rounded-md border border-surface-3 bg-surface-1 px-1 py-2 text-center text-xs text-text-secondary transition-colors hover:bg-surface-2 peer-checked:border-accent peer-checked:bg-accent-muted peer-checked:font-semibold peer-checked:text-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-accent">
                      {t(`appearance.option.${value}`)}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <form method="dialog" className="mt-6 flex justify-end">
          <button
            type="submit"
            className="min-h-10 rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {t('appearance.done')}
          </button>
        </form>
      </dialog>
    </>
  );
}
