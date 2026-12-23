import { readBudget, type Budget } from "../budget";

/**
 * Budget files. Everything heavy (key derivation, TOML) is loaded on demand,
 * so it costs nothing until a file is actually opened or protected.
 *
 *   plain:      { format: "budget-plan", version: 2, savedAt, budget }
 *   protected:  the same JSON inside the encrypted envelope of the previous app
 *   old backup: envelope with a version 1 snapshot (TOML inside)
 *   old TOML:   financials.toml
 */
const PLAIN_FORMAT = "budget-plan";
const FILE_VERSION = 2;

export interface OpenedFile {
  budget: Budget;
  savedAt: string | null;
  /** Set for files of the previous Budget Tracker. */
  legacy: { leftOut: string[]; check: string[] } | null;
}

export type FileProblem = "password-needed" | "wrong-password" | "not-a-budget" | "newer-version" | "insecure-page";

export class FileError extends Error {
  constructor(readonly code: FileProblem) {
    super(code);
  }
}

function parseJson(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

async function readLegacy(financials: string, settings: string, transactions: number, savedAt: string | null): Promise<OpenedFile> {
  const { convertLegacy } = await import("./legacy");
  let result;
  try {
    result = convertLegacy(financials, settings);
  } catch {
    throw new FileError("not-a-budget");
  }
  const formats = (settings.match(/^\s*\[\[importer\.formats\]\]/gm) ?? []).length;
  const leftOut = [
    transactions ? count(transactions, "bank transaction", "bank transactions") : "",
    formats ? count(formats, "import format", "import formats") : "",
    result.cashEntries ? count(result.cashEntries, "cash balance", "cash balances") : "",
  ].filter(Boolean);
  return { budget: result.budget, savedAt, legacy: { leftOut, check: result.check } };
}

export async function openFileText(text: string, password?: string): Promise<OpenedFile> {
  const json = parseJson(text);

  if (!json) {
    if (/^\s*\[\[\s*recurring_transactions\s*\]\]/m.test(text)) return readLegacy(text, "", 0, null);
    throw new FileError("not-a-budget");
  }

  if (json.format === "moonli-budget") {
    if (!password) throw new FileError("password-needed");
    if (!globalThis.crypto?.subtle) throw new FileError("insecure-page");
    const { openEnvelope, CryptoError } = await import("./envelope");
    let inner: string;
    try {
      inner = await openEnvelope(text, password);
    } catch (error) {
      if (error instanceof CryptoError && error.code === "wrong-password") throw new FileError("wrong-password");
      if (error instanceof CryptoError && error.code === "unsupported") throw new FileError("newer-version");
      throw new FileError("not-a-budget");
    }
    const payload = parseJson(inner);
    if (!payload) throw new FileError("not-a-budget");
    if (typeof payload.financialsToml === "string") {
      return readLegacy(
        payload.financialsToml,
        typeof payload.settingsToml === "string" ? payload.settingsToml : "",
        Array.isArray(payload.transactions) ? payload.transactions.length : 0,
        typeof payload.savedAt === "string" ? payload.savedAt : null,
      );
    }
    return readPlain(payload);
  }

  return readPlain(json);
}

function readPlain(json: Record<string, unknown>): OpenedFile {
  if (json.format !== PLAIN_FORMAT) throw new FileError("not-a-budget");
  if (typeof json.version === "number" && json.version > FILE_VERSION) throw new FileError("newer-version");
  const budget = readBudget(json.budget);
  if (!budget) throw new FileError("not-a-budget");
  return { budget, savedAt: typeof json.savedAt === "string" ? json.savedAt : null, legacy: null };
}

export async function createFileText(budget: Budget, savedAt: string, password: string): Promise<string> {
  const content = { format: PLAIN_FORMAT, version: FILE_VERSION, savedAt, budget };
  if (!password) return JSON.stringify(content, null, 2);
  if (!globalThis.crypto?.subtle) throw new FileError("insecure-page");
  const { sealEnvelope } = await import("./envelope");
  return sealEnvelope(JSON.stringify(content), password, savedAt);
}

export function downloadText(text: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/octet-stream" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  // Safari needs the URL to stay valid while the download starts.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function describeProblem(error: unknown): string {
  if (error instanceof FileError) {
    if (error.code === "wrong-password") return "That password doesn't open this file. Check for typos and try again.";
    if (error.code === "newer-version") return "This file was made by a newer version of the app. Reload the page to update, then open it again.";
    if (error.code === "insecure-page") return "Password protection only works when the page is opened over https.";
    if (error.code === "not-a-budget") return "This isn't a budget file, or it is damaged. Budget files end in .budget.";
  }
  return "The file could not be read. Try choosing it again.";
}

/**
 * The previous app kept its encrypted data in IndexedDB. When the new app runs on
 * the same address, that data is still there and can be taken over.
 */
export function readPreviousVault(): Promise<string | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") return resolve(null);
    try {
      const request = indexedDB.open("moonli-budget");
      // Only fires if the database never existed: abort, so none is created.
      request.onupgradeneeded = () => request.transaction?.abort();
      request.onerror = () => resolve(null);
      request.onsuccess = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("kv")) {
          db.close();
          return resolve(null);
        }
        const read = db.transaction("kv", "readonly").objectStore("kv").get("vault");
        read.onsuccess = () => {
          db.close();
          resolve(typeof read.result === "string" ? read.result : null);
        };
        read.onerror = () => {
          db.close();
          resolve(null);
        };
      };
    } catch {
      resolve(null);
    }
  });
}
