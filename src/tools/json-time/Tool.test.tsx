import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../../i18n/context';
import JsonTimeTool from './Tool';

describe('JSON time inspector', () => {
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  function mount() {
    localStorage.setItem('raccoon-locale', 'en');
    return render(<I18nProvider><JsonTimeTool /></I18nProvider>);
  }

  it('scans pasted JSON, shows time fields only, and copies results without changing the source', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    mount();
    const source = '{"id":1700000000,"created_at":1700000000,"date":"2026-12-16","when":"2026-12-16T03:00:00"}';
    const field = screen.getByLabelText('JSON input');
    fireEvent.change(field, { target: { value: source } });
    expect(screen.getByText('$.created_at')).toBeVisible();
    expect(screen.queryByText('$.id')).not.toBeInTheDocument();
    expect(screen.getByText('Calendar date · No time or time zone')).toBeVisible();
    expect(screen.getByText('No offset in the original; interpreted as UTC')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Copy results' }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    expect(screen.getByRole('status')).toHaveTextContent('Time field results copied');
    expect(field).toHaveValue(source);
  });

  it('loads the sample and clears stale results when the JSON becomes invalid', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Load example' }));
    expect(screen.getByText('$.items[0].expiresAt')).toBeVisible();
    fireEvent.change(screen.getByLabelText('JSON input'), { target: { value: '{' } });
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid JSON');
    expect(screen.queryByText('$.items[0].expiresAt')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy results' })).toBeDisabled();
  });
});
