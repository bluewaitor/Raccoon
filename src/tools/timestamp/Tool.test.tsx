import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../../i18n/context';
import TimestampTool from './Tool';

describe('timestamp tool', () => {
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  function mount() {
    localStorage.setItem('raccoon-locale', 'en');
    return render(<I18nProvider><TimestampTool /></I18nProvider>);
  }

  it('shows a live browser-zone clock even while editing a converted value', () => {
    mount();
    const clock = screen.getByRole('region', { name: 'Current time' });
    expect(within(clock).getByText(/Browser time zone/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Try a millisecond timestamp' }));
    expect(screen.getByText('2023-11-14T22:13:20.123Z')).toBeVisible();
    expect(within(clock).getByRole('button', { name: /Current time · Unix timestamp \(ms\)/ })).toBeVisible();
  });

  it('overrides timestamp units, validates date inputs, and copies a single result', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    mount();
    const field = screen.getByLabelText('Timestamp or date');
    fireEvent.change(field, { target: { value: '1234' } });
    fireEvent.change(screen.getByLabelText('Timestamp unit'), { target: { value: 'milliseconds' } });
    expect(screen.getByText('1970-01-01T00:00:01.234Z')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Output · Unix timestamp \(ms\)/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('1234'));
    expect(screen.getByRole('status')).toHaveTextContent(/copied/i);
    fireEvent.change(field, { target: { value: '2023-02-29' } });
    expect(screen.getByRole('alert')).toHaveTextContent(/couldn.t parse/i);
  });
});
