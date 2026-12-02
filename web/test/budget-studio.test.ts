// @vitest-environment jsdom
import { act, createElement, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { parseFinancials } from '../src/domain/config';

const mocks = vi.hoisted(() => ({ session: {} as Record<string, unknown> }));
vi.mock('../src/state/session', () => ({ useSession: () => mocks.session }));
import { BudgetPage } from '../src/ui/BudgetPage';
import { TopbarHostContext } from '../src/ui/common';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const saved = '[[recurring_transactions]]\ndescription = "Saved rent"\namount = -100\n';
const draft = '# draft\n[[recurring_transactions]]\ndescription = "Draft salary"\namount = 250\n';

let container: HTMLDivElement;
let root: Root;
let saveFinancials: ReturnType<typeof vi.fn>;
let setDraft: ReturnType<typeof vi.fn>;

function parsed(text: string) {
  const result = parseFinancials(text);
  if (!result.ok) throw new Error('Invalid test fixture');
  return result.value;
}

async function render(initialDraft: string | null = null, isSample = false, settings: Record<string, unknown> = {}, titleHost?: HTMLElement) {
  function Harness() {
    const [savedText, setSavedText] = useState(saved);
    const [draftText, setDraftText] = useState(initialDraft);
    setDraft.mockImplementation((_kind: string, text: string) => setDraftText(text));
    saveFinancials.mockImplementation(async (text: string) => {
      setSavedText(text);
      return { ok: true };
    });
    mocks.session = {
      snapshot: { financialsToml: savedText }, financials: parsed(savedText),
      settings: { currencySymbol: 'USD', roundAmounts: false, ...settings },
      drafts: { financials: draftText, settings: null }, isSample, setDraft, saveFinancials,
    };
    const page = createElement('div', null, createElement(BudgetPage), createElement('output', { 'data-testid': 'shared' }, parsed(savedText).recurring[0]?.description));
    return createElement(MemoryRouter, null, titleHost ? createElement(TopbarHostContext.Provider, { value: { titleControl: titleHost, subnav: null } }, page) : page);
  }
  await act(async () => root.render(createElement(Harness)));
}

function button(text: string) {
  const result = Array.from(container.querySelectorAll('button')).find((element) => element.textContent?.trim() === text || element.getAttribute('aria-label') === text);
  if (!result) throw new Error(`Button not found: ${text}`);
  return result;
}

function input(label: string) {
  const el = Array.from(container.querySelectorAll('label')).find((l) => l.textContent?.includes(label));
  const found = el?.querySelector('input') as HTMLInputElement | undefined;
  if (!found) throw new Error(`Input not found: ${label}`);
  return found;
}

async function click(element: HTMLElement) {
  await act(async () => element.click());
}

async function typeInto(el: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  });
}

beforeEach(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true });
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  saveFinancials = vi.fn();
  setDraft = vi.fn();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe('budget views (entries / split / visual, no TOML)', () => {
  it('defaults to recurring entries only, without the visual budget or any TOML tab', async () => {
    await render();
    expect(button('Recurring entries').getAttribute('aria-pressed')).toBe('true');
    expect(input('Description').value).toBe('Saved rent');
    expect(input('Purpose (Verwendungszweck)')).not.toBeNull();
    expect(input('Amount').value).toBe('-100.00');
    expect(container.querySelector('.studio-form')).not.toBeNull();
    expect(container.querySelector('.budget-inspector')).toBeNull();
    expect(container.textContent).not.toContain('TOML');
    expect(Array.from(container.querySelectorAll('button')).some((b) => b.textContent?.trim() === 'TOML')).toBe(false);
  });

  it('split view shows entries and visual budget side by side; visual shows only the inspector', async () => {
    await render();
    await click(button('Split view'));
    expect(container.querySelector('.studio-form')).not.toBeNull();
    expect(container.querySelector('.budget-inspector')?.textContent).toContain('Saved rent');

    await click(button('Visual Budget'));
    expect(container.querySelector('.studio-form')).toBeNull();
    expect(container.querySelector('.budget-inspector')?.textContent).toContain('Saved rent');
  });

  it('clicking an entry in the visual budget opens that entry in the form', async () => {
    await render(draft);
    await click(button('Visual Budget'));
    expect(container.querySelector('.studio-form')).toBeNull();
    await click(container.querySelector<HTMLButtonElement>('.bi-row')!);
    expect(button('Recurring entries').getAttribute('aria-pressed')).toBe('true');
    expect(input('Description').value).toBe('Draft salary');
    expect(container.querySelector('.budget-entry.is-selected')).not.toBeNull();
    expect(container.querySelector('.budget-entry.is-selected')?.textContent).toContain('Draft salary');
  });

  it('recurring entries collapse and expand for a quick overview', async () => {
    await render();
    await click(button('Add entry'));
    expect(container.querySelectorAll('.budget-entry')).toHaveLength(2);
    // Initially expanded: both field groups are rendered.
    expect(container.querySelectorAll('.budget-entry')).toHaveLength(2);

    // Collapse the first entry via its toggle (aria-expanded).
    const toggles = container.querySelectorAll<HTMLButtonElement>('.budget-entry-toggle');
    expect(toggles[0].getAttribute('aria-expanded')).toBe('true');
    await click(toggles[0]);
    expect(toggles[0].getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector('.budget-entry.is-collapsed')).not.toBeNull();
    // Collapsed: its Amount field is no longer rendered, summary is visible.
    expect(container.querySelectorAll('.budget-entry')[0].querySelectorAll('input')).toHaveLength(0);
    expect(container.querySelector('.budget-entry-summary')?.textContent).toContain('/mo');

    // Expand again.
    await click(container.querySelectorAll<HTMLButtonElement>('.budget-entry-toggle')[0]);
    expect(container.querySelector('.budget-entry.is-collapsed')).toBeNull();

    // Collapse all / expand all.
    await click(button('Collapse all'));
    expect(container.querySelectorAll('.budget-entry.is-collapsed')).toHaveLength(2);
    await click(button('Expand all'));
    expect(container.querySelectorAll('.budget-entry.is-collapsed')).toHaveLength(0);
  });

  it('edits a field and autosaves without a manual save button', async () => {
    vi.useFakeTimers();
    try {
      await render();
      await typeInto(input('Description'), 'New salary');
      expect(setDraft).toHaveBeenCalledWith('financials', expect.stringContaining('description = "New salary"'));
      expect(Array.from(container.querySelectorAll('button')).some((b) => b.textContent?.trim() === 'Save')).toBe(false);
      await act(async () => { vi.advanceTimersByTime(800); });
      expect(saveFinancials).toHaveBeenCalled();
      const savedText = saveFinancials.mock.calls[0][0] as string;
      expect(parsed(savedText).recurring[0].description).toBe('New salary');
    } finally {
      vi.useRealTimers();
    }
  });

  it('adds and removes entries via the form', async () => {
    await render();
    await click(button('Add entry'));
    expect(container.querySelectorAll('.budget-entry')).toHaveLength(2);
    await click(button('Remove'));
    expect(container.querySelectorAll('.budget-entry')).toHaveLength(1);
  });

  it('applies round_amounts and no-space-currency format in the visual budget', async () => {
    await render(draft, false, { roundAmounts: true });
    await click(button('Visual Budget'));
    expect(container.querySelector('.budget-inspector')?.textContent).toContain('+250USD');
  });

  it('uses the shared preview notice for the sample', async () => {
    await render(null, true);
    expect(container.querySelector('.sample-notice')?.textContent).toContain('Preview data is being shown.');
  });
});
