import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { I18nProvider } from '../../i18n/context';
import Tool from './Tool';
import { MAX_QUERY_ROWS } from './logic';

beforeEach(() => localStorage.setItem('raccoon-locale', 'en'));
afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'clipboard');
});

it('edits duplicate parameters, retains order, and copies the live generated URL', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  render(<I18nProvider><Tool /></I18nProvider>);

  const source = screen.getByLabelText('Source URL');
  const output = screen.getByLabelText('Generated URL');
  fireEvent.change(source, { target: { value: '/api/users?status=active&status=pending&q=%E5%8E%A6%E9%97%A8+test&flag#section' } });
  expect(screen.getByRole('textbox', { name: 'Name 1' })).toHaveValue('status');
  expect(screen.getByRole('textbox', { name: 'Name 2' })).toHaveValue('status');
  expect(screen.getByRole('textbox', { name: 'Value 3' })).toHaveValue('厦门 test');
  fireEvent.change(screen.getByRole('textbox', { name: 'Value 2' }), { target: { value: 'a+b & c' } });
  fireEvent.click(screen.getByRole('button', { name: 'Remove parameter 3' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add parameter' }));
  expect(screen.getByRole('textbox', { name: 'Name 4' })).toHaveFocus();
  fireEvent.change(screen.getByRole('textbox', { name: 'Name 4' }), { target: { value: 'page' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Value 4' }), { target: { value: '2' } });
  const expected = '/api/users?status=active&status=a%2Bb+%26+c&flag&page=2#section';
  expect(output).toHaveValue(expected);
  fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
  await waitFor(() => expect(writeText).toHaveBeenCalledWith(expected));
  expect(await screen.findByRole('button', { name: 'Copied!' })).toBeVisible();
});

it('provides an example and reparses it when the source changes', () => {
  render(<I18nProvider><Tool /></I18nProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Load example' }));
  expect(screen.getByLabelText('Value 1')).toHaveValue('hello world');
  fireEvent.change(screen.getByLabelText('Source URL'), { target: { value: '?flag' } });
  expect(screen.getByLabelText('Name 1')).toHaveValue('flag');
  expect(screen.queryByLabelText('Name 2')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Generated URL')).toHaveValue('?flag');
});


it('preserves oversized input but does not silently generate a truncated URL', () => {
  render(<I18nProvider><Tool /></I18nProvider>);
  const source = screen.getByLabelText('Source URL');
  const oversized = '/docs?' + 'a=1&'.repeat(MAX_QUERY_ROWS);
  fireEvent.change(source, { target: { value: oversized } });
  expect(source).toHaveValue(oversized);
  expect(screen.getByRole('alert')).toHaveTextContent(/Up to 200 parameters/);
  expect(screen.getByLabelText('Generated URL')).toHaveValue('');
  expect(screen.getByRole('button', { name: 'Copy' })).toBeDisabled();
});
