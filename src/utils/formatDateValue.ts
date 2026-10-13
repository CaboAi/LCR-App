export function formatDateValue(
  value: Date | string | number,
  options: Intl.DateTimeFormatOptions | undefined,
  locale: string,
): string {
  const date = value instanceof Date ? value : new Date(value);
  const calendarDate =
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  return date.toLocaleDateString(
    locale,
    calendarDate ? { ...options, timeZone: "UTC" } : options,
  );
}
