import type { TFunction } from 'i18next'

export const GENERIC_ERROR_KEY = 'errors.generic'

/**
 * Resolves a translation key to its message, falling back to the generic
 * error message when the key is missing. Use in catch blocks so a user
 * never sees a raw backend string or an untranslated key.
 */
export function getErrorMessage(key: string, t: TFunction): string {
  const message = t(key)
  return message === key ? t(GENERIC_ERROR_KEY) : message
}
