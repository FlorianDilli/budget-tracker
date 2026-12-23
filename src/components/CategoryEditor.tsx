"use client";

import { CATEGORY_COLORS, type Budget, type Category } from "@/lib/budget";
import { sameName } from "@/lib/draft";
import { PanelHeader } from "./ui";

const COLOR_NAMES = ["Blue", "Orange", "Violet", "Teal", "Amber", "Pink", "Sky", "Brown", "Plum", "Slate blue"];

export function CategoryEditor({
  budget,
  draft,
  onChange,
  onSave,
  onClose,
  onDelete,
}: {
  budget: Budget;
  draft: Category;
  onChange: (draft: Category) => void;
  onSave: () => void;
  onClose: () => void;
  onDelete: () => void;
}) {
  const count = budget.entries.filter((entry) => entry.categoryId === draft.id).length;
  const twin = budget.categories.find((category) => category.id !== draft.id && sameName(category.name, draft.name));
  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        if (draft.name.trim()) onSave();
      }}
    >
      <PanelHeader title="Edit category" onClose={onClose} />
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 pt-1 pb-6">
        <div>
          <label htmlFor="category-name" className="mb-1.5 block text-sm font-medium">
            Name
          </label>
          <input id="category-name" className="field" value={draft.name} autoComplete="off" onChange={(event) => onChange({ ...draft, name: event.target.value })} />
          {twin && <p className="mt-1.5 text-sm text-soft">You already have {twin.name}. Saving will merge the two.</p>}
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Colour</legend>
          <div className="grid grid-cols-5 gap-2">
            {CATEGORY_COLORS.map((color, index) => (
              <button
                key={color}
                type="button"
                aria-label={COLOR_NAMES[index]}
                aria-pressed={draft.color === index}
                onClick={() => onChange({ ...draft, color: index })}
                className="h-11 rounded-lg ring-ink ring-offset-2 ring-offset-panel aria-pressed:ring-2"
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
        </fieldset>
      </div>
      <footer className="flex items-center gap-2 border-t border-line px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button type="submit" className="btn btn-solid min-w-24" disabled={!draft.name.trim()}>
          Save
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn-quiet ml-auto text-short" onClick={onDelete} title={count ? "Its entries move to Other" : undefined}>
          Delete
        </button>
      </footer>
    </form>
  );
}
