"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { isActive, planMonth, priceAt, type Category, type Entry, type Lens } from "@/lib/budget";
import { applyCategory, applyDraft, checkDraft, editDraft, newDraft, removeCategory, type EntryDraft } from "@/lib/draft";
import { STARTERS, type Starter } from "@/lib/example";
import { readPreviousVault, type OpenedFile } from "@/lib/file";
import { useMediaQuery } from "@/lib/hooks";
import { moneyFormat } from "@/lib/money";
import { addMonths, currentMonth, longLabel, longMonth, shortLabel, yearOf, type YearMonth } from "@/lib/months";
import { store, useSaved, type Saved } from "@/lib/store";
import { CategoryEditor } from "./CategoryEditor";
import { EntryEditor } from "./EntryEditor";
import { dateLabel, OpenDialog, SaveDialog } from "./FileDialogs";
import { EntryList, Flow } from "./Flow";
import { MonthStrip } from "./MonthStrip";
import { Outlook } from "./Outlook";
import { SettingsDialog, useSystemTheme } from "./Settings";
import { Icon, Segmented, Sheet } from "./ui";

type Panel = { type: "entry"; draft: EntryDraft } | { type: "category"; draft: Category } | null;
type Dialog = { type: "open"; text: string; previous: boolean } | { type: "save" } | { type: "settings" } | null;
interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}

export function App() {
  const saved = useSaved();
  // The page is prepared without data; the budget appears once the browser has read it.
  return saved ? <Workspace saved={saved} /> : <div className="min-h-dvh" />;
}

function Workspace({ saved }: { saved: Saved }) {
  const [month, setMonth] = useState<YearMonth>(() => currentMonth());
  const [lens, setLens] = useState<Lens>("even");
  const [panel, setPanel] = useState<Panel>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [filePassword, setFilePassword] = useState("");
  const [previousVault, setPreviousVault] = useState<string | null>(null);
  const [panelKey, setPanelKey] = useState(0);
  const picker = useRef<HTMLInputElement>(null);
  const toastId = useRef(0);
  const docked = useMediaQuery("(min-width: 1240px)");
  useSystemTheme();

  const { budget } = saved;
  const money = moneyFormat(budget.currency, budget.hideCents);

  // Everything on the page shows the budget including what is being typed right now.
  const shown = useMemo(() => {
    if (panel?.type === "entry") return applyDraft(budget, panel.draft, month) ?? budget;
    if (panel?.type === "category") return { ...budget, categories: budget.categories.map((c) => (c.id === panel.draft.id ? panel.draft : c)) };
    return budget;
  }, [budget, panel, month]);
  const plan = useMemo(() => planMonth(shown, month, lens), [shown, month, lens]);

  useEffect(() => {
    if (saved.isExample || saved.budget.entries.length === 0) void readPreviousVault().then(setPreviousVault);
    // Only worth asking once per visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.action ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const notify = (text: string, action?: Toast["action"]) => {
    if (!store.isPersisting()) {
      setToast({ id: ++toastId.current, text: "This browser won’t store your budget. Save it as a file before you leave." });
      return;
    }
    setToast({ id: ++toastId.current, text, action });
  };
  const undoTo = (before: Saved): Toast["action"] => ({
    label: "Undo",
    run: () => {
      store.restore(before);
      setPanel(null);
    },
  });

  // ------------------------------------------------------------ panel actions

  const show = (next: Panel) => {
    setPanel(next);
    setPanelKey((key) => key + 1);
  };

  /** Clicking another entry keeps finished edits instead of dropping them. */
  const keepEdits = () => {
    if (panel?.type !== "entry" || Object.keys(checkDraft(panel.draft)).length) return;
    const next = applyDraft(budget, panel.draft, month);
    const id = panel.draft.id;
    if (!next || JSON.stringify(next.entries.find((e) => e.id === id)) === JSON.stringify(budget.entries.find((e) => e.id === id))) return;
    const before = store.get();
    store.update(() => next);
    notify(`${panel.draft.name.trim()} saved`, undoTo(before));
  };

  const openEntry = (id: string) => {
    if (panel?.type === "entry" && panel.draft.id === id) return;
    keepEdits();
    const entry = store.get().budget.entries.find((item) => item.id === id);
    if (entry) show({ type: "entry", draft: editDraft(entry, month) });
  };
  const openNew = (starter?: Starter) => {
    keepEdits();
    show({ type: "entry", draft: newDraft(store.get().budget, month, starter) });
  };
  const openCategory = (id: string) => {
    keepEdits();
    const category = store.get().budget.categories.find((item) => item.id === id);
    if (category) show({ type: "category", draft: category });
  };

  const saveEntry = (addAnother: boolean) => {
    if (panel?.type !== "entry") return;
    const next = applyDraft(budget, panel.draft, month);
    if (!next) return;
    const before = store.get();
    store.update(() => next);
    notify(`${panel.draft.name.trim()} ${panel.draft.isNew ? "added" : "saved"}`, undoTo(before));
    if (addAnother) show({ type: "entry", draft: { ...newDraft(next, month), kind: panel.draft.kind, picked: { ...panel.draft.picked, every: false, category: false } } });
    else setPanel(null);
  };

  const deleteEntry = () => {
    if (panel?.type !== "entry") return;
    const { id } = panel.draft;
    const name = budget.entries.find((entry) => entry.id === id)?.name ?? "Entry";
    const before = store.get();
    store.update((current) => ({ ...current, entries: current.entries.filter((entry) => entry.id !== id) }));
    setPanel(null);
    notify(`${name} deleted`, undoTo(before));
  };

  const closePanel = () => {
    const closed = panel;
    setPanel(null);
    if (closed?.type !== "entry") return;
    const typed = applyDraft(budget, closed.draft, month);
    const id = closed.draft.id;
    const changed = typed && JSON.stringify(typed.entries.find((e) => e.id === id)) !== JSON.stringify(budget.entries.find((e) => e.id === id));
    if (changed) notify("Changes not saved", { label: "Keep editing", run: () => show(closed) });
  };

  const saveCategory = () => {
    if (panel?.type !== "category") return;
    const { draft } = panel;
    store.update((current) => applyCategory(current, draft));
    setPanel(null);
  };
  const deleteCategory = () => {
    if (panel?.type !== "category") return;
    const { id, name } = panel.draft;
    const before = store.get();
    store.update((current) => removeCategory(current, id));
    setPanel(null);
    notify(`${name} deleted, its entries are now in Other`, undoTo(before));
  };

  const changeMonth = (next: YearMonth) => {
    // The form shows the price of the month in view, so it has to follow.
    if (panel?.type === "entry" && !panel.draft.isNew && !panel.draft.amountTouched) {
      const entry = budget.entries.find((item) => item.id === panel.draft.id);
      if (entry) setPanel({ type: "entry", draft: { ...panel.draft, amount: priceAt({ ...entry, prices: panel.draft.prices }, next) } });
    }
    setMonth(next);
  };

  // ------------------------------------------------------------- file actions

  const openFile = (file: OpenedFile, password: string) => {
    const before = store.get();
    store.replaceFromFile(file.budget);
    setFilePassword(password);
    setPanel(null);
    setDialog(null);
    setPreviousVault(null);
    notify(`Budget opened, ${file.budget.entries.length} entries`, undoTo(before));
  };
  const pickFile = () => picker.current?.click();
  const startOver = (run: () => void, text: string) => {
    const before = store.get();
    run();
    setPanel(null);
    setDialog(null);
    notify(text, undoTo(before));
  };

  const empty = shown.entries.length === 0;
  const unsaved = !saved.isExample && saved.changedAt !== null && (!saved.fileAt || saved.fileAt < saved.changedAt);

  const editor =
    panel?.type === "entry" ? (
      <EntryEditor key={panelKey} budget={budget} month={month} money={money} draft={panel.draft} onChange={(draft) => setPanel({ type: "entry", draft })} onSave={saveEntry} onClose={closePanel} onDelete={deleteEntry} />
    ) : panel?.type === "category" ? (
      <CategoryEditor key={panelKey} budget={budget} draft={panel.draft} onChange={(draft) => setPanel({ type: "category", draft })} onSave={saveCategory} onClose={closePanel} onDelete={deleteCategory} />
    ) : null;

  return (
    <div className="flex min-h-dvh flex-col">
      <input
        ref={picker}
        type="file"
        className="hidden"
        aria-label="Budget file"
        tabIndex={-1}
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) setDialog({ type: "open", text: await file.text(), previous: false });
        }}
      />

      <header className="sticky top-0 z-20 flex h-16 items-center gap-1 border-b border-line bg-bg pr-2 pl-4 sm:gap-2 sm:pr-4 sm:pl-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/logo.svg`} alt="" width={36} height={36} className="-ml-1" />
        <h1 className="mr-auto text-[17px] font-semibold tracking-[-0.01em]">
          Budget<span className="max-sm:hidden"> Tracker</span>
        </h1>
        <p className="mr-2 text-sm text-soft max-md:hidden">
          {saved.isExample ? "Example budget" : unsaved ? (saved.fileAt ? "Changed since your last file" : "Kept in this browser, no file saved yet") : saved.fileAt ? `File saved ${dateLabel(saved.fileAt)}` : ""}
        </p>
        <button type="button" className="btn btn-quiet px-2.5 sm:px-3.5" onClick={pickFile}>
          <Icon name="open" />
          <span>
            Open<span className="max-sm:sr-only"> file</span>
          </span>
        </button>
        <button type="button" className="btn btn-quiet px-2.5 sm:px-3.5" onClick={() => setDialog({ type: "save" })}>
          <span className="relative">
            <Icon name="save" />
            {unsaved && <span className="absolute -top-0.5 -right-1 size-2 rounded-full bg-short ring-2 ring-bg" />}
          </span>
          <span>
            Save<span className="max-sm:sr-only"> file</span>
            {unsaved && <span className="sr-only">, changed since the last one</span>}
          </span>
        </button>
        <button type="button" className="btn btn-quiet btn-icon" onClick={() => setDialog({ type: "settings" })} aria-label="Settings">
          <Icon name="settings" />
        </button>
      </header>

      <div className="flex flex-1">
        <main className="min-w-0 flex-1 px-4 pt-6 pb-28 sm:px-6 lg:px-10 lg:pt-8 lg:pb-16">
          <div className="mx-auto max-w-[1180px]">
            {(saved.isExample || previousVault) && (
              <Welcome
                isExample={saved.isExample}
                onEmpty={() => startOver(store.startEmpty, "Example removed")}
                onFile={pickFile}
                onPrevious={previousVault ? () => setDialog({ type: "open", text: previousVault, previous: true }) : null}
              />
            )}

            <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
              <div className="flex items-center gap-1">
                <h2 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.025em] sm:text-4xl">{longLabel(month)}</h2>
                <button type="button" className="btn btn-quiet btn-icon ml-1" onClick={() => changeMonth(addMonths(month, -1))} aria-label="Previous month">
                  <Icon name="back" />
                </button>
                <button type="button" className="btn btn-quiet btn-icon" onClick={() => changeMonth(addMonths(month, 1))} aria-label="Next month">
                  <Icon name="forward" />
                </button>
                {month !== currentMonth() && (
                  <button type="button" className="link px-1 text-sm text-soft" onClick={() => changeMonth(currentMonth())}>
                    Today
                  </button>
                )}
              </div>
              {!empty && (
                <dl className="grid w-full grid-cols-2 gap-x-6 gap-y-1 sm:flex sm:w-auto sm:items-end sm:gap-8">
                  <Figure label="In" value={money.full(plan.totalIn)} />
                  <Figure label="Out" value={money.full(plan.totalOut)} />
                  <div className={`rounded-lg px-3.5 py-2 max-sm:col-span-2 max-sm:flex max-sm:items-center max-sm:justify-between ${plan.left < 0 ? "bg-short-soft text-short" : "bg-keep text-keep-ink"}`}>
                    <dt className="font-medium sm:text-sm sm:font-normal">{plan.left < 0 ? "Not covered" : "Left over"}</dt>
                    <dd className="num text-xl leading-tight font-semibold tracking-[-0.01em] sm:text-2xl max-sm:py-1">{money.full(Math.abs(plan.left))}</dd>
                  </div>
                </dl>
              )}
            </div>

            {empty ? (
              <Empty onStart={openNew} onFile={pickFile} />
            ) : (
              <>
                <div className="mt-6">
                  <MonthStrip budget={shown} month={month} lens={lens} money={money} onMonth={changeMonth} />
                </div>

                <div className="mt-7 mb-6 flex flex-wrap items-center gap-x-4 gap-y-2.5">
                  <Segmented
                    label="How to count payments that are not monthly"
                    value={lens}
                    options={[
                      { value: "even", label: "Spread evenly" },
                      { value: "paid", label: "As paid" },
                    ]}
                    onChange={setLens}
                  />
                  <p className="text-sm text-soft">
                    {lens === "even" ? "Quarterly and yearly payments count as a monthly share." : "Every payment counts in full, in the month you pay it."}
                  </p>
                  <button type="button" className="btn btn-solid ml-auto max-sm:hidden" onClick={() => openNew()}>
                    <Icon name="plus" size={18} />
                    Add entry
                  </button>
                </div>

                <Flow
                  plan={plan}
                  lens={lens}
                  money={money}
                  selectedId={panel?.type === "entry" ? panel.draft.id : null}
                  onEntry={openEntry}
                  onCategory={openCategory}
                  belowCompact={
                    <section className="mt-12">
                      <h2 className="mb-5 text-xl font-semibold tracking-[-0.01em]">All entries</h2>
                      <EntryList plan={plan} lens={lens} money={money} onEntry={openEntry} onCategory={openCategory} />
                    </section>
                  }
                />

                <Inactive entries={plan.inactive.filter((entry) => budget.entries.some((item) => item.id === entry.id))} month={month} onEntry={openEntry} />
              </>
            )}

            {!docked && !empty && (
              <div className="mt-12 border-t border-line pt-8 sm:max-w-xl">
                <Outlook budget={shown} month={month} money={money} onEntry={openEntry} />
              </div>
            )}
          </div>
        </main>

        {docked && (!empty || panel) && (
          <aside className="sticky top-16 flex h-[calc(100dvh-4rem)] w-[23.5rem] shrink-0 flex-col border-l border-line bg-panel"
            aria-label={panel ? "Editor" : "Outlook"}
            onKeyDown={(event) => {
              if (event.key === "Escape" && panel) closePanel();
            }}
          >
            {editor ?? (
              <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-8 pb-10">
                <Outlook budget={shown} month={month} money={money} onEntry={openEntry} />
              </div>
            )}
          </aside>
        )}
      </div>

      {!empty && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex justify-center pb-[max(1rem,env(safe-area-inset-bottom))] sm:hidden">
          <button type="button" className="btn btn-solid pointer-events-auto min-h-12 rounded-xl px-5 shadow-lg shadow-black/20" onClick={() => openNew()}>
            <Icon name="plus" />
            Add entry
          </button>
        </div>
      )}

      {!docked && panel && (
        <Sheet key={panelKey} label="Editor" onClose={closePanel}>
          {editor}
        </Sheet>
      )}

      {dialog?.type === "open" && <OpenDialog text={dialog.text} fromPreviousApp={dialog.previous} saved={saved} onOpen={openFile} onClose={() => setDialog(null)} />}
      {dialog?.type === "save" && (
        <SaveDialog
          saved={saved}
          initialPassword={filePassword}
          onClose={() => setDialog(null)}
          onSaved={(filename, at, password) => {
            store.markFileSaved(at);
            setFilePassword(password);
            setDialog(null);
            notify(`Saved ${filename}`);
          }}
        />
      )}
      {dialog?.type === "settings" && (
        <SettingsDialog
          budget={budget}
          onClose={() => setDialog(null)}
          onChange={(patch) => store.update((current) => ({ ...current, ...patch }))}
          onStartEmpty={() => startOver(store.startEmpty, "Started with an empty budget")}
          onExample={() => startOver(store.loadExample, "Example loaded")}
        />
      )}

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-30 flex justify-center px-4 sm:bottom-6">
        {toast && (
          <div key={toast.id} className="pointer-events-auto flex min-h-12 items-center gap-4 rounded-xl bg-ink py-1.5 pr-2 pl-4 text-bg shadow-lg shadow-black/20">
            <span>{toast.text}</span>
            {toast.action ? (
              <button
                type="button"
                className="min-h-9 rounded-md px-2.5 font-semibold underline underline-offset-4 focus-visible:outline-bg"
                onClick={() => {
                  setToast(null);
                  toast.action?.run();
                }}
              >
                {toast.action.label}
              </button>
            ) : (
              <span className="w-1" />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="py-2">
      <dt className="text-sm text-soft">{label}</dt>
      <dd className="num text-xl leading-tight font-medium sm:text-2xl">{value}</dd>
    </div>
  );
}

function Welcome({ isExample, onEmpty, onFile, onPrevious }: { isExample: boolean; onEmpty: () => void; onFile: () => void; onPrevious: (() => void) | null }) {
  return (
    <section aria-label="Getting started" className="mb-8 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl bg-panel px-5 py-4">
      <p className="max-w-[52ch] min-w-0 flex-1 basis-72">
        {onPrevious ? (
          "Your budget from the previous version is still in this browser. You can continue with it here."
        ) : (
          <>
            <strong className="font-semibold">This is an example.</strong> Click any payment to see how it is set up. When you are ready, start with your own.
          </>
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        {onPrevious && (
          <button type="button" className="btn btn-solid" onClick={onPrevious}>
            Take over my budget
          </button>
        )}
        {isExample && (
          <button type="button" className={`btn ${onPrevious ? "" : "btn-solid"}`} onClick={onEmpty}>
            Start my own
          </button>
        )}
        <button type="button" className="btn" onClick={onFile}>
          Open a budget file
        </button>
      </div>
    </section>
  );
}

function Empty({ onStart, onFile }: { onStart: (starter?: Starter) => void; onFile: () => void }) {
  const group = (kind: Starter["kind"], other: string) => (
    <div className="flex flex-wrap gap-2">
      {STARTERS.filter((starter) => starter.kind === kind).map((starter) => (
        <button key={starter.name} type="button" className="chip min-h-11 px-4 text-base" onClick={() => onStart(starter)}>
          {starter.name}
        </button>
      ))}
      <button type="button" className="chip min-h-11 px-4 text-base" onClick={() => onStart({ name: "", kind })}>
        <Icon name="plus" size={16} />
        {other}
      </button>
    </div>
  );
  return (
    <section className="mt-10 max-w-2xl space-y-8">
      <div>
        <h3 className="mb-3 text-lg font-semibold">What comes in every month?</h3>
        {group("in", "Other income")}
      </div>
      <div>
        <h3 className="mb-3 text-lg font-semibold">What do you pay regularly?</h3>
        {group("out", "Something else")}
      </div>
      <p className="text-soft">
        Already have a budget?{" "}
        <button type="button" className="link text-ink" onClick={onFile}>
          Open a budget file
        </button>
      </p>
    </section>
  );
}

/** Ended and future entries stay reachable without crowding the month. */
function Inactive({ entries, month, onEntry }: { entries: Entry[]; month: YearMonth; onEntry: (id: string) => void }) {
  if (!entries.length) return null;
  const when = (entry: Entry) => {
    if (entry.start && entry.start > month) return `starts ${shortLabel(entry.start)}`;
    return entry.end && !isActive(entry, month) ? `ended ${shortLabel(entry.end)}` : "";
  };
  return (
    <details className="group mt-10 border-t border-line pt-4">
      <summary className="flex list-none items-center gap-2 text-soft [&::-webkit-details-marker]:hidden">
        <span className="transition-transform group-open:rotate-180">
          <Icon name="down" size={18} />
        </span>
        {entries.length} not running in {yearOf(month) === yearOf(currentMonth()) ? longMonth(month) : longLabel(month)}
      </summary>
      <ul className="mt-2 sm:max-w-lg">
        {entries.map((entry) => (
          <li key={entry.id}>
            <button type="button" className="flex min-h-11 w-full items-center gap-3 rounded-md px-2 text-left hover:bg-hover" onClick={() => onEntry(entry.id)}>
              <span className="min-w-0 truncate">{entry.name}</span>
              <span className="ml-auto shrink-0 text-sm text-soft">{when(entry)}</span>
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
