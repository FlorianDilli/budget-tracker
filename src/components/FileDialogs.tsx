"use client";

import { useEffect, useState } from "react";
import { createFileText, describeProblem, downloadText, FileError, openFileText, type OpenedFile } from "@/lib/file";
import type { Saved } from "@/lib/store";
import { Icon, PanelHeader, Sheet } from "./ui";

export function dateLabel(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

const entries = (n: number) => `${n} ${n === 1 ? "entry" : "entries"}`;

function PasswordField({ id, label, value, onChange, autoComplete, invalid, autoFocus }: { id: string; label: string; value: string; onChange: (value: string) => void; autoComplete: string; invalid?: boolean; autoFocus?: boolean }) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <div className="flex gap-2">
        <input id={id} className="field" type={visible ? "text" : "password"} value={value} autoComplete={autoComplete} data-autofocus={autoFocus || undefined} aria-invalid={invalid} onChange={(event) => onChange(event.target.value)} />
        <button type="button" className="btn min-h-11" onClick={() => setVisible(!visible)}>
          {visible ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}

/** Reads a chosen file, asks for its password if needed, and confirms before replacing anything. */
export function OpenDialog({
  text,
  fromPreviousApp,
  saved,
  onOpen,
  onClose,
}: {
  text: string;
  fromPreviousApp: boolean;
  saved: Saved;
  onOpen: (file: OpenedFile, password: string) => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState<"reading" | "password" | "confirm" | "failed">("reading");
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState("");
  const [file, setFile] = useState<OpenedFile | null>(null);
  const [busy, setBusy] = useState(false);

  const read = async (secret?: string) => {
    try {
      const opened = await openFileText(text, secret);
      // Nothing of the user's own to lose and nothing to report: open it straight away.
      const nothingHere = saved.isExample || saved.budget.entries.length === 0;
      if (nothingHere && !opened.legacy) return onOpen(opened, secret ?? "");
      setFile(opened);
      setStep("confirm");
    } catch (error) {
      if (error instanceof FileError && error.code === "password-needed") return setStep("password");
      setProblem(describeProblem(error));
      setStep(error instanceof FileError && error.code === "wrong-password" ? "password" : "failed");
    }
  };

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void read();
    });
    return () => {
      cancelled = true;
    };
    // The dialog is mounted once per chosen file.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (step === "reading") return null;

  if (step === "password") {
    return (
      <Sheet label="Enter the password" onClose={onClose}>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (!password) return;
            setBusy(true);
            setProblem("");
            await read(password);
            setBusy(false);
          }}
        >
          <PanelHeader title={fromPreviousApp ? "Take over your old budget" : "This file has a password"} onClose={onClose} />
          <div className="space-y-4 px-5 pb-5">
            {fromPreviousApp && <p className="text-soft">Enter the password you used in the previous version. The old data itself stays untouched.</p>}
            <PasswordField id="open-password" label="Password" value={password} onChange={setPassword} autoComplete="current-password" invalid={Boolean(problem)} autoFocus />
            {problem && (
              <p role="alert" className="text-sm text-short">
                {problem}
              </p>
            )}
            <button type="submit" className="btn btn-solid" disabled={busy || !password}>
              {busy ? "Opening…" : "Open budget"}
            </button>
          </div>
        </form>
      </Sheet>
    );
  }

  if (step === "failed" || !file) {
    return (
      <Sheet label="File not opened" onClose={onClose}>
        <PanelHeader title="File not opened" onClose={onClose} />
        <div className="space-y-4 px-5 pb-5">
          <p>{problem}</p>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      </Sheet>
    );
  }

  const replaces = !saved.isExample && saved.budget.entries.length > 0;
  return (
    <Sheet label="Open this budget" onClose={onClose}>
      <PanelHeader title={replaces ? "Replace the budget on this device?" : "Your budget is ready"} onClose={onClose} />
      <div className="space-y-4 overflow-y-auto px-5 pb-5">
        <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5">
          <dt className="text-soft">File</dt>
          <dd>
            {entries(file.budget.entries.length)}
            {file.savedAt && `, saved ${dateLabel(file.savedAt)}`}
          </dd>
          {replaces && (
            <>
              <dt className="text-soft">This device</dt>
              <dd>
                {entries(saved.budget.entries.length)}
                {saved.changedAt && `, changed ${dateLabel(saved.changedAt)}`}
              </dd>
            </>
          )}
        </dl>
        {file.legacy && file.legacy.leftOut.length > 0 && <p className="text-soft">Left out, because this app only plans: {file.legacy.leftOut.join(", ")}.</p>}
        {file.legacy && file.legacy.check.length > 0 && (
          <div className="rounded-lg bg-hover px-3.5 py-3">
            <p>The payment month was missing or unclear for these. Open them once to check it:</p>
            <p className="mt-1 font-medium">{file.legacy.check.join(", ")}</p>
          </div>
        )}
        <div className="flex gap-2">
          <button type="button" className="btn btn-solid" onClick={() => onOpen(file, file.legacy ? "" : password)}>
            {replaces ? "Replace" : "Open budget"}
          </button>
          <button type="button" className="btn" onClick={onClose}>
            {replaces ? "Keep this device’s budget" : "Cancel"}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

export function SaveDialog({ saved, initialPassword, onSaved, onClose }: { saved: Saved; initialPassword: string; onSaved: (filename: string, at: string, password: string) => void; onClose: () => void }) {
  const [password, setPassword] = useState(initialPassword);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  return (
    <Sheet label="Save as file" onClose={onClose}>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setProblem("");
          try {
            const now = new Date();
            const at = now.toISOString();
            const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
            const filename = `budget-${day}.budget`;
            downloadText(await createFileText(saved.budget, at, password), filename);
            onSaved(filename, at, password);
          } catch (error) {
            setProblem(error instanceof FileError ? describeProblem(error) : "The file could not be created. Try again.");
            setBusy(false);
          }
        }}
      >
        <PanelHeader title="Save as file" onClose={onClose} />
        <div className="space-y-4 px-5 pb-5">
          <p className="text-soft">Your budget lives in this browser only. Save it as a file to back it up, or open the file on another device to continue there.</p>
          <PasswordField id="save-password" label="Password (optional)" value={password} onChange={setPassword} autoComplete="new-password" />
          <p className="text-sm text-soft">{password ? "You will need this password to open the file. It cannot be recovered." : "Without a password, anyone who has the file can read it."}</p>
          {problem && (
            <p role="alert" className="text-sm text-short">
              {problem}
            </p>
          )}
          <button type="submit" className="btn btn-solid" disabled={busy}>
            <Icon name="save" size={18} />
            {busy ? "Saving…" : "Save file"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
