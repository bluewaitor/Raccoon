import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../../i18n/context';
import BatchTimestampTool from './Tool';

describe('batch timestamp tool', () => {
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  function mount() {
    localStorage.setItem('raccoon-locale', 'en');
    return render(<I18nProvider><BatchTimestampTool /></I18nProvider>);
  }

  it('pastes mixed rows, copies TSV and leaves the source untouched', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    mount();
    const source = '1700000000\n\n=1+1\n1700000000123';
    const field = screen.getByLabelText('Time list');
    fireEvent.change(field, { target: { value: source } });
    expect(screen.getByText('Line 3')).toBeVisible();
    expect(screen.getByText('2 converted · 1 invalid')).toBeVisible();
    expect(screen.getByText('2023-11-14T22:13:20.123Z')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Copy TSV' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining("\n3\t'=1+1\t")));
    expect(field).toHaveValue(source);
    expect(screen.getByRole('status')).toHaveTextContent('Copied');
  });

  it('loads the example and applies a manual unit choice', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Load example' }));
    expect(screen.getByText('3 converted · 0 invalid')).toBeVisible();
    fireEvent.change(screen.getByLabelText('Time list'), { target: { value: '1001' } });
    fireEvent.change(screen.getByLabelText('Unit'), { target: { value: 'milliseconds' } });
    expect(screen.getByText('1970-01-01T00:00:01.001Z')).toBeVisible();
  });
});
