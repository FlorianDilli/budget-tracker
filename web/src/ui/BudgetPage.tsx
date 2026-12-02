import { useEffect, useMemo, useRef, useState } from 'react';
import { parseFinancials, serializeFinancials, type Financials } from '../domain/config';
import { SAMPLE_FINANCIALS } from '../domain/sample';
import { useSession, type SaveResult } from '../state/session';
import { BudgetInspector } from './BudgetInspector';
import { BudgetForm } from './BudgetForm';
import { SectionTabs, useSectionParam, type SectionItem } from './SectionTabs';
import { PageHeader, PreviewNotice } from './common';
import './budget-studio.css';

// The three budget views: only the recurring entries, both side by side
// (split view), or only the visual budget. There is no TOML view any more —
// the form fields are the only way to edit the budget.
type View = 'entries' | 'split' | 'visual';
const VIEWS = ['entries', 'split', 'visual'] as const;
// Old URLs used ?view=form|budget|toml; normalize those onto the new views.
const LEGACY_VIEWS: Record<string, View> = { form: 'entries', budget: 'visual', toml: 'entries' };
const VIEW_ITEMS = [
  { id: 'entries', label: 'Recurring entries' },
  { id: 'split', label: 'Split view' },
  { id: 'visual', label: 'Visual Budget' },
] as const satisfies readonly SectionItem<View>[];

function readFinancials(text: string, fallback: Financials): Financials {
  const parsed = parseFinancials(text);
  return parsed.ok ? parsed.value : fallback;
}

export function BudgetPage() {
  const session = useSession();
  const { snapshot, financials, drafts, isSample } = session;
  const [rawView, setView] = useSectionParam<View>('view', VIEWS, 'entries');
  const view: View = LEGACY_VIEWS[rawView as string] ?? rawView;
  const [notice, setNotice] = useState('');
  // Entry chosen from the visual budget: it is opened (expanded and
  // highlighted) in the recurring-entries form instead of a TOML line.
  const [selectedEntry, setSelectedEntry] = useState<{ index: number; nonce: number } | null>(null);
  const draft = drafts.financials ?? (isSample ? SAMPLE_FINANCIALS : snapshot?.financialsToml ?? '');
  const parsed = useMemo(() => parseFinancials(draft), [draft]);
  const saveFinancialsRef = useRef(session.saveFinancials);
  saveFinancialsRef.current = session.saveFinancials;

  // The form is edited as structured fields; the TOML text is only the
  // internal storage representation (serializeFinancials) behind the fields.
  const [form, setForm] = useState<Financials>(() => readFinancials(draft, financials));
  const pushed = useRef(draft);
  const initialText = useRef(serializeFinancials(readFinancials(draft, financials)));
  useEffect(() => {
    if (draft !== pushed.current) {
      pushed.current = draft;
      const next = parseFinancials(draft);
      if (next.ok) setForm(next.value);
    }
  }, [draft]);

  const text = serializeFinancials(form);
  const formParsed = parseFinancials(text);
  const savedText = serializeFinancials(readFinancials(snapshot?.financialsToml ?? '', financials));
  const valid = parseFinancials(text).ok;
  const dirty = text !== initialText.current && text !== savedText;
  const display: Financials = valid ? form : parsed.ok ? parsed.value : financials;

  // Autosave: no manual Save button. Debounced so typing does not spam writes.
  useEffect(() => {
    if (!dirty || !valid) return;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const result: SaveResult = await saveFinancialsRef.current(text);
          setNotice(result.ok ? '' : 'Not saved. Fix the errors first.');
        } catch (error) {
          setNotice(`Not saved: ${error instanceof Error ? error.message : String(error)}`);
        }
      })();
    }, 800);
    return () => window.clearTimeout(timer);
  }, [text, dirty, valid]);

  if (!snapshot) return null;

  const updateForm = (next: Financials) => {
    setForm(next);
    setNotice('');
    const nextText = serializeFinancials(next);
    if (parseFinancials(nextText).ok) {
      pushed.current = nextText;
      session.setDraft('financials', nextText);
    }
  };

  const openEntry = (index: number) => {
    setSelectedEntry((prev) => ({ index, nonce: (prev?.nonce ?? 0) + 1 }));
    // From the visual-only view, go to the entries; in split view stay put.
    if (view === 'visual') setView('entries');
  };

  return <div className={`page budget-page budget-page--${view}`}>
    <PageHeader title="Budget">
      <SectionTabs items={VIEW_ITEMS} value={view} onChange={setView} label="Budget view" />
    </PageHeader>
    <PreviewNotice isSample={isSample} />
    {notice && <p className="muted small" role="status">{notice}</p>}
    {!parsed.ok && <div className="studio-status" role="status">Invalid draft. Showing the saved budget.</div>}
    <section className={`budget-studio budget-studio--${view}`} aria-label="Budget studio">
      <div className={`studio-panels studio-${view}`}>
        {view !== 'visual' && (
          <div className="studio-form">
            <BudgetForm
              value={form}
              onChange={updateForm}
              selectedIndex={selectedEntry?.index ?? null}
              selectedNonce={selectedEntry?.nonce ?? 0}
            />
            {!formParsed.ok && <div className="error-banner" role="alert"><span>{formParsed.issues[0]?.message}</span></div>}
          </div>
        )}
        {view !== 'entries' && (
          <div className="studio-inspector">
            <BudgetInspector financials={display} onEntryClick={openEntry} />
          </div>
        )}
      </div>
    </section>
  </div>;
}
