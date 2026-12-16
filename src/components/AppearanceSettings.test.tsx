import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../App';
import { APPEARANCE_KEY, DEFAULT_APPEARANCE, readAppearance } from '../appearance';

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('raccoon-locale', 'en');
  vi.stubGlobal('scrollTo', vi.fn());
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  } });
});

afterEach(() => {
  localStorage.clear();
  for (const key of ['theme', 'font', 'size']) delete document.documentElement.dataset[key];
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('puts accessible controls on real app pages and persists all three choices', async () => {
  const app = render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Appearance' }));
  const settings = within(screen.getByRole('dialog', { name: 'Appearance' }));

  expect(settings.getByRole('group', { name: 'Theme' })).toBeVisible();
  expect(within(settings.getByRole('group', { name: 'Theme' })).getByRole('radio', { name: 'System' })).toBeChecked();

  fireEvent.click(settings.getByRole('radio', { name: 'Dark' }));
  fireEvent.click(settings.getByRole('radio', { name: 'Serif' }));
  fireEvent.click(settings.getByRole('radio', { name: 'Large' }));
  expect(document.documentElement.dataset).toMatchObject({ theme: 'dark', font: 'serif', size: 'large' });
  expect(readAppearance()).toEqual({ theme: 'dark', font: 'serif', size: 'large' });

  app.unmount();
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Appearance' }));
  const reopened = within(screen.getByRole('dialog', { name: 'Appearance' }));
  expect(reopened.getByRole('radio', { name: 'Dark' })).toBeChecked();
  expect(reopened.getByRole('radio', { name: 'Serif' })).toBeChecked();
  expect(reopened.getByRole('radio', { name: 'Large' })).toBeChecked();
});

it('uses defaults if preference storage is malformed or blocked', () => {
  localStorage.setItem(APPEARANCE_KEY, '{"theme":"oops","font":"serif","size":9}');
  expect(readAppearance()).toEqual({ ...DEFAULT_APPEARANCE, font: 'serif' });
  localStorage.setItem(APPEARANCE_KEY, '{');
  expect(readAppearance()).toEqual(DEFAULT_APPEARANCE);
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  expect(readAppearance()).toEqual(DEFAULT_APPEARANCE);
});
