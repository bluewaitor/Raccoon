export const APPEARANCE_KEY = 'raccoon-appearance';

export const APPEARANCE_OPTIONS = {
  theme: ['system', 'light', 'dark'],
  font: ['system', 'sans', 'serif'],
  size: ['small', 'default', 'large'],
} as const;

export type Appearance = {
  [Key in keyof typeof APPEARANCE_OPTIONS]: typeof APPEARANCE_OPTIONS[Key][number];
};

export const DEFAULT_APPEARANCE: Appearance = { theme: 'system', font: 'system', size: 'default' };

function readOption<Key extends keyof Appearance>(key: Key, value: unknown): Appearance[Key] {
  return APPEARANCE_OPTIONS[key].find((option) => option === value) as Appearance[Key] | undefined
    ?? DEFAULT_APPEARANCE[key];
}

export function readAppearance(): Appearance {
  try {
    const value = JSON.parse(localStorage.getItem(APPEARANCE_KEY) ?? '{}');
    return {
      theme: readOption('theme', value?.theme),
      font: readOption('font', value?.font),
      size: readOption('size', value?.size),
    };
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

export function applyAppearance(appearance: Appearance) {
  for (const key of Object.keys(appearance) as Array<keyof Appearance>) {
    document.documentElement.dataset[key] = appearance[key];
  }
}

export function saveAppearance(appearance: Appearance) {
  applyAppearance(appearance);
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance));
  } catch {
    // The selection still applies if the browser disables storage.
  }
}
