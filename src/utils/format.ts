import i18n from "../i18n";
import { formatDateValue } from "./formatDateValue";

export type CurrencyCode = "MXN" | "USD";

type DateInput = Date | string | number;

const LOCALE_MAP: Record<string, string> = {
  en: "en-US",
  es: "es-MX",
};

const DEFAULT_LOCALE = "en-US";

/**
 * Resolves a BCP-47 locale for Intl formatters from the active i18n language.
 * Only the formatting STYLE follows the UI language — never the currency.
 */
export function resolveLocale(lang: string = i18n.language): string {
  const base = (lang || "").split("-")[0];
  return LOCALE_MAP[base] ?? DEFAULT_LOCALE;
}

function toDate(value: DateInput): Date {
  return value instanceof Date ? value : new Date(value);
}

/**
 * Formats a currency amount. The currency comes from the DATA (what the amount
 * is quoted in); only the number style follows the UI locale. Pass `locale` to
 * pin formatting (e.g. fixed-language legal documents).
 */
export function formatCurrency(
  amount: number,
  currency: CurrencyCode = "MXN",
  locale: string = resolveLocale(),
): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Formats a currency amount in compact notation (e.g. $1.2M).
 */
export function formatCurrencyCompact(
  amount: number,
  currency: CurrencyCode = "MXN",
  locale: string = resolveLocale(),
): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(amount);
}

/**
 * Formats a plain number with locale-aware separators.
 */
export function formatNumber(
  value: number,
  options?: Intl.NumberFormatOptions,
  locale: string = resolveLocale(),
): string {
  return new Intl.NumberFormat(locale, options).format(value);
}

/**
 * Formats a date with locale-aware month names and date order.
 */
export function formatDate(
  value: DateInput,
  options?: Intl.DateTimeFormatOptions,
  locale: string = resolveLocale(),
): string {
  return formatDateValue(value, options, locale);
}

/**
 * Formats a time with locale-aware conventions.
 */
export function formatTime(
  value: DateInput,
  options?: Intl.DateTimeFormatOptions,
  locale: string = resolveLocale(),
): string {
  return toDate(value).toLocaleTimeString(locale, options);
}
