import { formatCurrency, formatCurrencyCompact, type CurrencyCode } from './format'

/**
 * Formats a number as currency.
 *
 * Thin wrapper around {@link formatCurrency} kept for the existing call sites.
 * The number STYLE follows the active UI language; the currency follows the
 * data. Prefer importing `formatCurrency` from `utils/format` in new code.
 *
 * @param amount - The amount to format
 * @param currency - Currency code ('MXN' or 'USD')
 */
export function formatPrice(amount: number, currency: CurrencyCode = 'MXN'): string {
  return formatCurrency(amount, currency)
}

/**
 * Formats a number as compact currency (e.g., $1.2M).
 */
export function formatPriceCompact(amount: number, currency: CurrencyCode = 'MXN'): string {
  return formatCurrencyCompact(amount, currency)
}
