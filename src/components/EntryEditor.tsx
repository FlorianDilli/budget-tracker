"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { categoryColor, nextColor, nextPayment, priceIndexAt, rhythmHits, rhythmName, type Budget, type Entry, type Price } from "@/lib/budget";
import { applyDraft, asksSince, checkDraft, chooseCategory, draftPrices, sameName, withName, type DraftErrors, type EntryDraft } from "@/lib/draft";
import { DEFAULT_CATEGORIES, STARTERS } from "@/lib/example";
import { amountToInput, divideCents, parseAmount, type Cents, type MoneyFormat } from "@/lib/money";
import { addMonths, currentMonth, longLabel, longMonth, MONTHS_LONG, MONTHS_SHORT, ym, yearOf, type YearMonth } from "@/lib/months";
import { Dot, Icon, MonthField, PanelHeader, Segmented } from "./ui";

const RHYTHMS = [
  { every: 1, label: "Monthly" },
  { every: 3, label: "Quarterly" },
  { every: 6, label: "Half-yearly" },
  { every: 12, label: "Yearly" },
];

interface Props {
  budget: Budget;
  month: YearMonth;
  money: MoneyFormat;
  draft: EntryDraft;
  onChange: (draft: EntryDraft) => void;
  onSave: (addAnother: boolean) => void;
  onClose: () => void;
  onDelete: () => void;
}

export function EntryEditor({ budget, month, money, draft, onChange, onSave, onClose, onDelete }: Props) {
  const id = useId();
  const [errors, setErrors] = useState<DraftErrors>({});
  const [other, setOther] = useState(!RHYTHMS.some((rhythm) => rhythm.every === draft.every));
  const [typingCategory, setTypingCategory] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  // A new entry starts in the name field. An existing one only moves the focus
  // here, so phones do not open the keyboard before anything is chosen.
  const { isNew } = draft;
  useEffect(() => {
    if (!isNew) form.current?.focus({ preventScroll: true });
  }, [isNew]);

  const set = (patch: Partial<EntryDraft>) => {
    onChange({ ...draft, ...patch });
    if (Object.keys(errors).length) setErrors({});
  };

  const submit = (addAnother: boolean) => {
    const found = checkDraft(draft);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (!first) return onSave(addAnother);
    // Wait for the message to appear, then put the cursor where it is needed.
    requestAnimationFrame(() => form.current?.querySelector<HTMLElement>(`[data-field="${first}"]`)?.focus());
  };

  const setEvery = (every: number) => set({ every, anchor: draft.anchor ?? month, picked: { ...draft.picked, every: true } });

  const setPrices = (prices: Price[]) => {
    const sorted = [...prices].sort((a, b) => (a.from ?? "").localeCompare(b.from ?? ""));
    set({ prices: sorted, amount: sorted[priceIndexAt(sorted, month)].cents, amountTouched: false });
  };

  const suggestions = budget.categories.length < 5 ? DEFAULT_CATEGORIES.filter((name) => !budget.categories.some((category) => sameName(category.name, name))) : [];
  if (draft.newCategory && !suggestions.some((name) => sameName(name, draft.newCategory!))) suggestions.push(draft.newCategory);
  const pickCategory = (name: string | null) => {
    const next = name ? chooseCategory(draft, budget, name) : { ...draft, categoryId: null, newCategory: null };
    onChange({ ...next, picked: { ...draft.picked, category: true } });
  };

  const prices = draftPrices(draft, month);
  const hasDetails = Boolean(draft.start || draft.end || draft.note || prices.length > 1);
  const [openDetails] = useState(hasDetails && !draft.isNew);

  return (
    <form
      ref={form}
      noValidate
      tabIndex={-1}
      data-autofocus={draft.isNew ? undefined : true}
      aria-label={draft.isNew ? "New entry" : `Edit ${draft.name}`}
      className="flex min-h-0 flex-1 flex-col outline-none"
      onSubmit={(event) => {
        event.preventDefault();
        submit(false);
      }}
    >
      <PanelHeader title={draft.isNew ? "New entry" : "Edit entry"} onClose={onClose} />

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 pt-1 pb-6">
        <Segmented
          fill
          label="Direction"
          value={draft.kind}
          options={[
            { value: "out", label: "Money out" },
            { value: "in", label: "Money in" },
          ]}
          onChange={(kind) => set({ kind, picked: { ...draft.picked, kind: true } })}
        />

        <Field label="Name" htmlFor={`${id}name`} error={errors.name}>
          <input
            id={`${id}name`}
            data-field="name"
            className="field"
            value={draft.name}
            autoFocus={draft.isNew}
            data-autofocus={draft.isNew || undefined}
            autoComplete="off"
            placeholder={draft.kind === "in" ? "Salary" : "Netflix, rent, car insurance"}
            aria-invalid={Boolean(errors.name)}
            onChange={(event) => {
              onChange(withName(draft, event.target.value, budget));
              setErrors({});
            }}
          />
          {draft.isNew && !draft.name && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {STARTERS.filter((starter) => (draft.kind === "in") === (starter.kind === "in") && !budget.entries.some((entry) => sameName(entry.name, starter.name)))
                .slice(0, 6)
                .map((starter) => (
                  <button
                    key={starter.name}
                    type="button"
                    className="chip text-soft"
                    onClick={() => {
                      onChange(withName(draft, starter.name, budget));
                      form.current?.querySelector<HTMLElement>('[data-field="amount"]')?.focus();
                    }}
                  >
                    {starter.name}
                  </button>
                ))}
            </div>
          )}
        </Field>

        <Field label={draft.every === 1 ? "Amount" : "Amount per payment"} htmlFor={`${id}amount`} error={errors.amount}>
          <div className="relative">
            <CentsInput
              id={`${id}amount`}
              data-field="amount"
              className="field num h-14 pr-14 text-2xl font-semibold"
              cents={draft.amount}
              placeholder={amountToInput(0)}
              aria-invalid={Boolean(errors.amount)}
              onCents={(amount) => set({ amount, amountTouched: true })}
            />
            <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-lg text-soft" aria-hidden="true">
              {money.symbol}
            </span>
          </div>
          {asksSince(draft, month) && (
            <fieldset className="mt-3 space-y-1">
              <legend className="sr-only">Since when does this amount apply?</legend>
              <Radio name={`${id}since`} checked={draft.priceMode === "from"} onChange={() => set({ priceMode: "from" })}>
                New amount from {longLabel(month)}
              </Radio>
              <Radio name={`${id}since`} checked={draft.priceMode === "always"} onChange={() => set({ priceMode: "always" })}>
                Correct the old amount, earlier months too
              </Radio>
            </fieldset>
          )}
        </Field>

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">How often</legend>
          <div className="flex flex-wrap gap-1.5">
            {RHYTHMS.map((rhythm) => (
              <button
                key={rhythm.every}
                type="button"
                className="chip"
                aria-pressed={!other && draft.every === rhythm.every}
                onClick={() => {
                  setOther(false);
                  setEvery(rhythm.every);
                }}
              >
                {rhythm.label}
              </button>
            ))}
            <button
              type="button"
              className="chip"
              aria-pressed={other}
              onClick={() => {
                setOther(true);
                if (!other) setEvery(2);
              }}
            >
              Other
            </button>
          </div>
          {other && (
            <label className="mt-3 flex items-center gap-2.5">
              Every
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={120}
                className="field num w-20"
                value={draft.every}
                onChange={(event) => {
                  const every = Math.round(Number(event.target.value));
                  if (every >= 1 && every <= 120) setEvery(every);
                }}
              />
              months
            </label>
          )}
        </fieldset>

        {draft.every > 1 && <PaymentMonths draft={draft} month={month} error={errors.anchor} onAnchor={(anchor) => set({ anchor })} />}

        {draft.every > 1 && draft.amount !== null && <Meaning budget={budget} draft={draft} month={month} money={money} />}

        {draft.kind === "out" && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Category</legend>
            <div className="flex flex-wrap gap-1.5">
              {budget.categories.map((category) => (
                <button key={category.id} type="button" className="chip" aria-pressed={draft.categoryId === category.id} onClick={() => pickCategory(category.name)}>
                  <Dot color={categoryColor(category)} />
                  {category.name}
                </button>
              ))}
              {suggestions.map((name) => {
                const chosen = draft.newCategory !== null && sameName(draft.newCategory, name);
                return (
                  <button key={name} type="button" className="chip" aria-pressed={chosen} onClick={() => pickCategory(name)}>
                    {chosen && <Dot color={`var(--c${nextColor(budget.categories)})`} />}
                    {name}
                  </button>
                );
              })}
              <button type="button" className="chip" aria-pressed={!draft.categoryId && !draft.newCategory} onClick={() => pickCategory(null)}>
                <Dot color="var(--other)" />
                Other
              </button>
              {!typingCategory && (
                <button type="button" className="chip" onClick={() => setTypingCategory(true)}>
                  <Icon name="plus" size={15} />
                  New
                </button>
              )}
            </div>
            {typingCategory && (
              <NewCategory
                onDone={(name) => {
                  if (name) pickCategory(name);
                  setTypingCategory(false);
                }}
              />
            )}
          </fieldset>
        )}

        <details open={openDetails} className="group border-t border-line pt-4">
          <summary className="flex list-none items-center gap-2 font-medium [&::-webkit-details-marker]:hidden">
            <span className="transition-transform group-open:rotate-180">
              <Icon name="down" size={18} />
            </span>
            Start, end, price changes, note
          </summary>
          <div className="space-y-5 pt-4">
            <div className="space-y-3">
              <Field label="First month">
                <MonthField label="First month" value={draft.start} emptyLabel="Always there" fallbackYear={yearOf(month)} onChange={(start) => set({ start })} />
              </Field>
              <Field label="Last month" error={errors.end}>
                <div data-field="end" tabIndex={-1} className="outline-none">
                  <MonthField label="Last month" value={draft.end} emptyLabel="No end" fallbackYear={yearOf(month)} onChange={(end) => set({ end })} />
                </div>
              </Field>
            </div>

            <div>
              <h3 className="mb-1.5 text-sm font-medium">Price changes</h3>
              {prices.length > 1 && (
                <ul className="mb-2 space-y-2">
                  {prices.map((price, index) => (
                    <li key={index} className="flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        {price.from === null ? (
                          <span className="px-0.5 text-soft">At first</span>
                        ) : (
                          <MonthField label={`Price change ${index}`} value={price.from} fallbackYear={yearOf(month)} onChange={(from) => from && setPrices(prices.map((p, i) => (i === index ? { ...p, from } : p)))} />
                        )}
                      </div>
                      <CentsInput
                        className="field num w-24 shrink-0 text-right"
                        aria-label={price.from ? `Amount from ${longLabel(price.from)}` : "First amount"}
                        cents={price.cents}
                        onCents={(cents) => cents !== null && setPrices(prices.map((p, i) => (i === index ? { ...p, cents } : p)))}
                      />
                      {index > 0 ? (
                        <button type="button" className="btn btn-quiet w-9 shrink-0 p-0" aria-label={`Remove price change ${index}`} onClick={() => setPrices(prices.filter((_, i) => i !== index))}>
                          <Icon name="close" size={16} />
                        </button>
                      ) : (
                        <span className="w-9 shrink-0" />
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                className="link text-soft disabled:opacity-60"
                disabled={!prices.length}
                onClick={() => {
                  const last = prices[prices.length - 1];
                  const from = last.from && last.from > month ? addMonths(last.from, 1) : addMonths(month, 1);
                  setPrices([...prices, { from, cents: last.cents }]);
                }}
              >
                Add a price change
              </button>
            </div>

            <Field label="Note" htmlFor={`${id}note`}>
              <input id={`${id}note`} className="field" value={draft.note} placeholder="Contract number, notice period" onChange={(event) => set({ note: event.target.value })} />
            </Field>
          </div>
        </details>
      </div>

      <footer className="flex flex-wrap items-center gap-2 border-t border-line px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button type="submit" className="btn btn-solid min-w-24">
          {draft.isNew ? "Add" : "Save"}
        </button>
        {draft.isNew ? (
          <button type="button" className="btn" onClick={() => submit(true)}>
            Add and enter next
          </button>
        ) : (
          <>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="btn btn-quiet ml-auto text-short" onClick={onDelete}>
              Delete
            </button>
          </>
        )}
      </footer>
    </form>
  );
}

function Field({ label, htmlFor, error, children }: { label: string; htmlFor?: string; error?: string; children: ReactNode }) {
  return (
    <div>
      {htmlFor ? (
        <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium">
          {label}
        </label>
      ) : (
        <span className="mb-1.5 block text-sm font-medium">{label}</span>
      )}
      {children}
      {error && (
        <p role="alert" className="mt-1.5 text-sm text-short">
          {error}
        </p>
      )}
    </div>
  );
}

function Radio({ name, checked, onChange, children }: { name: string; checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm">
      <input type="radio" name={name} checked={checked} onChange={onChange} className="size-4 shrink-0 accent-ink" />
      {children}
    </label>
  );
}

/** Keeps exactly what was typed, and reports cents. */
function CentsInput({ cents, onCents, ...rest }: { cents: Cents | null; onCents: (cents: Cents | null) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const read = (text: string) => {
    const parsed = parseAmount(text);
    // Direction is set at the top of the form, so a typed minus sign is not needed.
    return parsed === null ? null : Math.abs(parsed);
  };
  const [typed, setTyped] = useState({ text: cents === null ? "" : amountToInput(cents), seen: cents });
  // Follows changes made elsewhere in the form, but never rewrites what is being typed.
  if (typed.seen !== cents) {
    setTyped({ text: read(typed.text) === cents ? typed.text : cents === null ? "" : amountToInput(cents), seen: cents });
  }
  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={typed.text}
      onChange={(event) => {
        setTyped({ ...typed, text: event.target.value });
        onCents(read(event.target.value));
      }}
    />
  );
}

/** Tap one month; the rest of the rhythm lights up by itself. */
function PaymentMonths({ draft, month, error, onAnchor }: { draft: EntryDraft; month: YearMonth; error?: string; onAnchor: (anchor: YearMonth) => void }) {
  const [year, setYear] = useState(draft.anchor && draft.every > 12 ? yearOf(draft.anchor) : yearOf(month));
  const sameEveryYear = 12 % draft.every === 0;
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{sameEveryYear && draft.every < 12 ? "Paid in (tap any one)" : "Paid in"}</legend>
      {!sameEveryYear && (
        <div className="mb-2 flex items-center gap-1">
          <button type="button" className="btn btn-quiet w-9 p-0" onClick={() => setYear(year - 1)} aria-label="Previous year">
            <Icon name="back" size={16} />
          </button>
          <span className="num w-12 text-center font-medium">{year}</span>
          <button type="button" className="btn btn-quiet w-9 p-0" onClick={() => setYear(year + 1)} aria-label="Next year">
            <Icon name="forward" size={16} />
          </button>
        </div>
      )}
      <div className="grid grid-cols-6 gap-1.5">
        {MONTHS_SHORT.map((label, index) => {
          const value = ym(year, index + 1);
          const hit = rhythmHits(draft.every, draft.anchor, value);
          return (
            <button
              key={label}
              type="button"
              data-field={index === 0 ? "anchor" : undefined}
              aria-pressed={hit}
              aria-label={`${MONTHS_LONG[index]} ${sameEveryYear ? "" : year}`.trim()}
              onClick={() => onAnchor(value)}
              className="min-h-10 rounded-lg border border-line bg-field text-sm hover:border-edge aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:font-medium aria-pressed:text-bg"
            >
              {label}
            </button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-sm text-short">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** Says in one sentence what the settings above amount to. */
function Meaning({ budget, draft, month, money }: { budget: Budget; draft: EntryDraft; month: YearMonth; money: MoneyFormat }) {
  const entry: Entry | undefined = applyDraft(budget, draft, month)?.entries.find((item) => item.id === draft.id);
  if (!entry || draft.amount === null) return null;
  const now = currentMonth();
  const next = nextPayment(entry, now);
  return (
    <p className="rounded-lg bg-hover px-3.5 py-3 leading-relaxed text-soft">
      {money.full(draft.amount)} {rhythmName(draft.every)} is <strong className="num font-semibold text-ink">{money.full(divideCents(draft.amount, draft.every))} a month</strong>.
      {next && (next === now ? ` The next payment is this month.` : ` The next payment is in ${yearOf(next) === yearOf(now) ? longMonth(next) : longLabel(next)}.`)}
    </p>
  );
}

function NewCategory({ onDone }: { onDone: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <div className="mt-2.5 flex gap-2">
      <input
        className="field"
        autoFocus
        aria-label="Name of the new category"
        placeholder="Name of the category"
        value={name}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            onDone(name.trim());
          }
        }}
      />
      <button type="button" className="btn min-h-11" onClick={() => onDone(name.trim())}>
        {name.trim() ? "Use" : "Cancel"}
      </button>
    </div>
  );
}
