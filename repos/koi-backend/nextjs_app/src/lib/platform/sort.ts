/**
 * One ordering for every care list (batch 5): newest first by Date.parse, id as the tiebreak (descending, stable).
 * Stored dates are server ISO-8601 strings (Date.toISOString(): millisecond precision, `Z`); fixtures and older
 * documents may lack milliseconds. An unparseable or missing date sorts last.
 */
export const timeOf = (value: string | null | undefined): number => {
  const t = value ? Date.parse(value) : NaN;
  return Number.isFinite(t) ? t : -Infinity;
};
export function newestFirst<T extends { id: string }>(items: readonly T[], date: (item: T) => string | null | undefined): T[] {
  return [...items].sort((a, b) => {
    const d = timeOf(date(b)) - timeOf(date(a));
    if (d > 0 || d < 0) return d;
    return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
  });
}
