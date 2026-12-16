import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { I18nProvider } from '../../i18n/context';
import Tool from './Tool';

beforeEach(() => localStorage.setItem('raccoon-locale', 'en'));
afterEach(() => {
  localStorage.clear();
  Reflect.deleteProperty(navigator, 'clipboard');
});

it('selects nested fields across records and copies TSV in the selection order', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  render(<I18nProvider><Tool /></I18nProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Load example' }));
  expect(screen.getByRole('combobox', { name: 'Record array' })).toHaveValue('$.data.users');
  fireEvent.click(screen.getByRole('checkbox', { name: 'profile.city' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'note' }));
  const table = within(screen.getByRole('table'));
  expect(table.getByRole('columnheader', { name: 'profile.city' })).toBeVisible();
  expect(table.getByRole('columnheader', { name: 'note' })).toBeVisible();
  expect(table.getAllByText('Missing field')).toHaveLength(3);
  expect(table.getByText('New member')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Copy TSV' }));
  await waitFor(() => expect(writeText).toHaveBeenCalledWith('profile.city\tnote\r\n厦门\t\r\n上海\t\r\n\tNew member'));
  expect(await screen.findByRole('button', { name: 'TSV copied' })).toBeVisible();
});

it('switches arrays, clears incompatible picks, and surfaces invalid JSON', () => {
  render(<I18nProvider><Tool /></I18nProvider>);
  const input = screen.getByRole('textbox', { name: 'Source JSON' });
  fireEvent.change(input, { target: { value: '{"items":[{"id":1}],"other":[{"city":"厦门"}]}' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'id' }));
  fireEvent.change(screen.getByRole('combobox', { name: 'Record array' }), { target: { value: '$.other' } });
  expect(screen.getByRole('checkbox', { name: 'city' })).not.toBeChecked();
  expect(screen.getByRole('button', { name: 'Copy TSV' })).toBeDisabled();
  fireEvent.change(input, { target: { value: '{' } });
  expect(screen.getByRole('alert')).toHaveTextContent('Invalid JSON');
});

it('shows an editable-source precision warning and a manual copy fallback', async () => {
  const writeText = vi.fn().mockRejectedValue(new Error('blocked'));
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  render(<I18nProvider><Tool /></I18nProvider>);
  fireEvent.change(screen.getByRole('textbox', { name: 'Source JSON' }), { target: { value: '[{"id":9007199254740993}]' } });
  expect(screen.getByText(/outside the browser’s exact range/)).toBeVisible();
  fireEvent.click(screen.getByRole('checkbox', { name: 'id' }));
  fireEvent.click(screen.getByRole('button', { name: 'Copy TSV' }));
  expect(await screen.findByRole('textbox', { name: 'TSV text' })).toHaveValue("id\n'9007199254740992");
});
