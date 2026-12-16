import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { I18nProvider } from '../../i18n/context';
import TextLinesTool from './Tool';
import { MAX_TEXT_LENGTH } from './logic';

afterEach(() => localStorage.clear());

it('cleans and sorts lines without modifying the original', () => {
  localStorage.setItem('raccoon-locale', 'en');
  render(<I18nProvider><TextLinesTool /></I18nProvider>);
  const source = screen.getByLabelText('Source text');
  const output = screen.getByLabelText('Cleaned text');
  fireEvent.change(source, { target: { value: ' item10\n\n item2\nITEM2\nitem2' } });
  expect(output).toHaveValue('item10\nitem2\nITEM2');
  fireEvent.click(screen.getByRole('checkbox', { name: 'Ignore case when deduplicating' }));
  fireEvent.change(screen.getByRole('combobox', { name: 'Sort order' }), { target: { value: 'asc' } });
  expect(output).toHaveValue('item2\nitem10');
  expect(source).toHaveValue(' item10\n\n item2\nITEM2\nitem2');
});

it('warns on oversized input without presenting partial output', () => {
  localStorage.setItem('raccoon-locale', 'en');
  render(<I18nProvider><TextLinesTool /></I18nProvider>);
  fireEvent.change(screen.getByLabelText('Source text'), { target: { value: 'x'.repeat(MAX_TEXT_LENGTH + 1) } });
  expect(screen.getByRole('alert')).toHaveTextContent('250,000');
  expect(screen.getByLabelText('Cleaned text')).toHaveValue('');
  expect(screen.getByRole('button', { name: 'Copy' })).toBeDisabled();
});
