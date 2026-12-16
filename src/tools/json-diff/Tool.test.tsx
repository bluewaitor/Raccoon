import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { I18nProvider } from '../../i18n/context';
import JsonDiffTool from './Tool';

beforeEach(() => {
  localStorage.setItem('raccoon-locale', 'en');
  vi.stubGlobal('scrollTo', vi.fn());
});

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderTool() {
  render(<I18nProvider><JsonDiffTool /></I18nProvider>);
  return {
    before: screen.getByLabelText('Before', { selector: 'textarea' }),
    after: screen.getByLabelText('After', { selector: 'textarea' }),
    compare: screen.getByRole('button', { name: 'Compare JSON' }),
  };
}

it('opens JSON Diff from the real tools menu, filters the sample, and copies a path', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard: { writeText } }));
  render(<App />);
  const nav = await screen.findByRole('navigation', { name: 'Tools' }, { timeout: 4000 });
  fireEvent.click(within(nav).getByRole('button', { name: /^.*JSON Diff/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Try an example' }, { timeout: 4000 }));
  const results = screen.getByRole('region', { name: 'Differences' });
  expect(within(results).getAllByRole('listitem')).toHaveLength(3);
  fireEvent.click(within(results).getByRole('button', { name: 'Changed · 1' }));
  expect(within(results).getAllByRole('listitem')).toHaveLength(1);
  expect(within(results).getByText('"pending"')).toBeVisible();
  expect(within(results).getByText('"done"')).toBeVisible();
  fireEvent.click(within(results).getByRole('button', { name: 'Copy path $.data.items[2].status' }));
  expect(writeText).toHaveBeenCalledWith('$.data.items[2].status');
  expect(await within(results).findByText('Copied!', { selector: 'button' })).toBeVisible();
}, 10000);

it('ignores object order, resets stale results on edits, and shows a side-specific error', () => {
  const { before, after, compare } = renderTool();
  fireEvent.change(before, { target: { value: '{"a":1,"b":2}' } });
  fireEvent.change(after, { target: { value: '{"b":2,"a":1}' } });
  fireEvent.click(compare);
  expect(screen.getByText('No differences. The JSON values are equivalent.')).toBeVisible();

  fireEvent.change(after, { target: { value: '{"b":}' } });
  expect(screen.queryByText('No differences. The JSON values are equivalent.')).not.toBeInTheDocument();
  fireEvent.click(compare);
  expect(after).toHaveAttribute('aria-invalid', 'true');
  expect(before).toHaveAttribute('aria-invalid', 'false');
  expect(screen.getByRole('alert')).toHaveTextContent('Invalid JSON');
});

it('does not treat distinct, unrepresentable integer IDs as equal', () => {
  const { before, after, compare } = renderTool();
  fireEvent.change(before, { target: { value: '9007199254740992' } });
  fireEvent.change(after, { target: { value: '9007199254740993' } });
  fireEvent.click(compare);
  expect(screen.getAllByRole('alert')).toHaveLength(2);
  expect(screen.queryByText('No differences. The JSON values are equivalent.')).not.toBeInTheDocument();
});

it('limits initial results while keeping later differences reachable', () => {
  const { before, after, compare } = renderTool();
  fireEvent.change(before, { target: { value: JSON.stringify(Array(51).fill(1)) } });
  fireEvent.change(after, { target: { value: JSON.stringify(Array(51).fill(2)) } });
  fireEvent.click(compare);
  const results = screen.getByRole('region', { name: 'Differences' });
  expect(within(results).getAllByRole('listitem')).toHaveLength(50);
  fireEvent.click(within(results).getByRole('button', { name: 'Show more differences' }));
  expect(within(results).getAllByRole('listitem')).toHaveLength(51);
});
