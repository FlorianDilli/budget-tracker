/** Money is always integer cents. The only rounding is a payment split over months. */
export type Cents = number;

/** Divides a payment over several months, rounding half away from zero. */
export function divideCents(cents: Cents, divisor: number): Cents {
  if (divisor === 1) return cents;
  const value = cents / divisor;
  return value < 0 ? -Math.round(-value) : Math.round(value);
}

/**
 * Reads what people actually type: "13.99", "13,99", "1.234,50", "1,234.50", "980 €".
 * A separator followed by one or two final digits is the decimal mark, any other is grouping.
 */
export function parseAmount(input: string): Cents | null {
  const text = input.replace(/[\s'’]/g, "").replace(/[^\d.,-]/g, "");
  const match = /^(-?)([\d.,]*?)(?:[.,](\d{1,2}))?$/.exec(text);
  if (!match) return null;
  const whole = match[2].replace(/[.,]/g, "");
  const fraction = match[3] ?? "";
  if (!whole && !fraction) return null;
  const cents = Number(whole || "0") * 100 + Number(fraction.padEnd(2, "0") || "0");
  if (!Number.isSafeInteger(cents)) return null;
  return match[1] ? -cents : cents;
}

export interface MoneyFormat {
  /** 1.234,50 € in the reader's own number style. */
  full: (cents: Cents) => string;
  /** Without currency symbol, for columns and charts. */
  plain: (cents: Cents) => string;
  /** Whole units, for tight spots such as the month strip. */
  compact: (cents: Cents) => string;
  symbol: string;
  symbolFirst: boolean;
}

const cache = new Map<string, MoneyFormat>();

export function moneyFormat(currency: string, hideCents: boolean): MoneyFormat {
  const key = `${currency}|${hideCents}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const digits = hideCents ? 0 : 2;
  const range = { minimumFractionDigits: digits, maximumFractionDigits: digits };
  const full = new Intl.NumberFormat(undefined, { style: "currency", currency, ...range });
  const plain = new Intl.NumberFormat(undefined, range);
  const compact = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
  const parts = full.formatToParts(1);
  // Avoids "-0" after rounding small negative values.
  const units = (cents: Cents, step: number) => Math.round(cents / step) / (100 / step) || 0;
  const step = hideCents ? 100 : 1;
  const format: MoneyFormat = {
    full: (cents) => full.format(units(cents, step)),
    plain: (cents) => plain.format(units(cents, step)),
    compact: (cents) => compact.format(units(cents, 100)),
    symbol: parts.find((part) => part.type === "currency")?.value ?? currency,
    symbolFirst: parts.findIndex((part) => part.type === "currency") < parts.findIndex((part) => part.type === "integer"),
  };
  cache.set(key, format);
  return format;
}

/** Text for an amount field, using the reader's decimal mark. */
export function amountToInput(cents: Cents): string {
  const mark = new Intl.NumberFormat(undefined).formatToParts(1.1).find((part) => part.type === "decimal")?.value ?? ".";
  const abs = Math.abs(cents);
  const fraction = abs % 100;
  const text = `${Math.floor(abs / 100)}${fraction ? mark + String(fraction).padStart(2, "0") : ""}`;
  return cents < 0 ? `-${text}` : text;
}

export const CURRENCIES = ["EUR", "USD", "GBP", "CHF", "SEK", "NOK", "DKK", "PLN", "CZK", "CAD", "AUD", "JPY"];
const SYMBOLS: Record<string, string> = { "€": "EUR", $: "USD", "£": "GBP", "¥": "JPY", FR: "CHF", "FR.": "CHF" };

export function normalizeCurrency(value: unknown): string {
  if (typeof value !== "string") return "EUR";
  const text = value.trim().toUpperCase();
  const code = SYMBOLS[text] ?? text;
  if (!/^[A-Z]{3}$/.test(code)) return "EUR";
  try {
    new Intl.NumberFormat(undefined, { style: "currency", currency: code });
    return code;
  } catch {
    return "EUR";
  }
}
