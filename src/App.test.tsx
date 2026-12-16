import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from './App';

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

it('opens the timestamp converter from the first item on the real tool menu', async () => {
  localStorage.setItem('raccoon-locale', 'en');
  vi.stubGlobal('scrollTo', vi.fn());
  render(<App />);

  const nav = await screen.findByRole('navigation', { name: 'Tools' });
  const first = within(nav).getAllByRole('button')[0]!;
  expect(first).toHaveTextContent('Timestamp Converter');
  fireEvent.click(first);

  const input = await screen.findByLabelText('Timestamp or date');
  fireEvent.change(input, { target: { value: '2026-12-16T19:09:27+08:00' } });
  expect(screen.getByText('2026-12-16T11:09:27.000Z')).toBeVisible();
  const editableDate = screen.getByLabelText('Date and time (editable)');
  expect(editableDate).not.toHaveValue('');
  fireEvent.change(editableDate, { target: { value: '2026-12-16T19:09:28+08:00' } });
  expect(input).toHaveValue(String(Date.parse('2026-12-16T11:09:28Z')));
  expect(screen.getByText('2026-12-16T11:09:28.000Z')).toBeVisible();
  expect(first).toHaveAttribute('aria-current', 'page');
});
