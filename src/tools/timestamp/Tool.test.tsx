import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../../i18n/context';
import TimestampTool from './Tool';

describe('timestamp tool', () => {
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  function mount() {
    localStorage.setItem('raccoon-locale', 'en');
    return render(<I18nProvider><TimestampTool /></I18nProvider>);
  }

  it('ticks on wall-clock seconds without changing input or converted output', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-16T12:00:00.250Z'));
    mount();
    const clock = within(screen.getByRole('region', { name: 'Current time' }));
    expect(clock.getByText(/Browser time zone/)).toBeVisible();
    expect(clock.getByText('2026-12-16T12:00:00.250Z')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Try a millisecond timestamp' }));
    const timestamp = screen.getByLabelText('Timestamp or date');
    const calendar = screen.getByLabelText('Date and time (editable)');
    const convertedDate = (calendar as HTMLInputElement).value;

    act(() => vi.advanceTimersByTime(750));
    expect(clock.getByText('2026-12-16T12:00:01.000Z')).toBeVisible();
    act(() => vi.advanceTimersByTime(1000));
    expect(clock.getByText('2026-12-16T12:00:02.000Z')).toBeVisible();
    expect(timestamp).toHaveValue('1700000000123');
    expect(calendar).toHaveValue(convertedDate);
    expect(screen.getByText('2023-11-14T22:13:20.123Z')).toBeVisible();
  });

  it('catches up on focus and uses the exact current millisecond on demand', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-16T12:00:00.000Z'));
    mount();
    const clock = within(screen.getByRole('region', { name: 'Current time' }));
    vi.setSystemTime(new Date('2026-12-16T12:05:30.125Z'));
    fireEvent.focus(window);
    expect(clock.getByText('2026-12-16T12:05:30.125Z')).toBeVisible();

    act(() => vi.advanceTimersByTime(100));
    fireEvent.click(screen.getByRole('button', { name: 'Use current time' }));
    expect(screen.getByLabelText('Timestamp or date')).toHaveValue(String(Date.parse('2026-12-16T12:05:30.225Z')));
    expect(screen.getByLabelText('Timestamp unit')).toHaveValue('milliseconds');
    expect(clock.getByText('2026-12-16T12:05:30.225Z')).toBeVisible();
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

  it('pre-fills an editable date and updates the timestamp as that date changes', () => {
    mount();
    const timestamp = screen.getByLabelText('Timestamp or date');
    const calendar = screen.getByLabelText('Date and time (editable)');
    fireEvent.change(screen.getByLabelText('ISO date without a time zone'), { target: { value: 'utc' } });
    fireEvent.change(timestamp, { target: { value: '1700000000123' } });
    expect(calendar).toHaveValue('2023-11-14T22:13:20.123');
    fireEvent.change(calendar, { target: { value: '2023-11-14T22:13:21.123' } });
    expect(timestamp).toHaveValue('1700000001123');
    expect(screen.getByText('2023-11-14T22:13:21.123Z')).toBeVisible();
    expect(screen.getByText('1700000001')).toBeVisible();
    fireEvent.change(timestamp, { target: { value: '1700000002123' } });
    expect(calendar).toHaveValue('2023-11-14T22:13:22.123');
  });

  it('keeps invalid draft text while clearing the opposite field and its old results', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Try an offset date' }));
    const timestamp = screen.getByLabelText('Timestamp or date');
    const calendar = screen.getByLabelText('Date and time (editable)');
    expect(timestamp).toHaveValue('1797419340000');
    expect(screen.getByText('2026-12-16T11:09:00.000Z')).toBeVisible();
    fireEvent.change(calendar, { target: { value: '2026' } });
    expect(calendar).toHaveValue('2026');
    expect(calendar).toHaveAttribute('aria-invalid', 'true');
    expect(timestamp).toHaveValue('');
    expect(screen.queryByText('2026-12-16T11:09:00.000Z')).not.toBeInTheDocument();
    fireEvent.change(calendar, { target: { value: '' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(timestamp).toHaveValue('');
  });

  it('formats seconds without losing millisecond precision when editing back', () => {
    mount();
    const timestamp = screen.getByLabelText('Timestamp or date');
    const date = screen.getByLabelText('Date and time (editable)');
    fireEvent.change(date, { target: { value: '1970-01-01T00:00:01.001Z' } });
    expect(timestamp).toHaveValue('1.001');
    fireEvent.change(screen.getByLabelText('Timestamp unit'), { target: { value: 'milliseconds' } });
    expect(timestamp).toHaveValue('1001');
    fireEvent.change(screen.getByLabelText('Timestamp unit'), { target: { value: 'seconds' } });
    expect(timestamp).toHaveValue('1.001');
    fireEvent.change(timestamp, { target: { value: '1.002' } });
    expect(screen.getByText('1970-01-01T00:00:01.002Z')).toBeVisible();
  });

});
