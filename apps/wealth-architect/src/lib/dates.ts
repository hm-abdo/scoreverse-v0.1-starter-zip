/** Dates are plain "YYYY-MM-DD" strings everywhere, so time zones cannot shift them. */
export function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: process.env.APP_TIMEZONE || "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(day: string, n: number) {
  const d = utc(day);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}
export const monthOf = (day: string) => day.slice(0, 7);
export const monthStart = (month: string) => `${month}-01`;
export function addMonths(month: string, n: number) {
  const d = utc(`${month}-01`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return iso(d).slice(0, 7);
}
/** The last n months, oldest first, ending with the given month. */
export const lastMonths = (month: string, n: number) => Array.from({ length: n }, (_, i) => addMonths(month, i - n + 1));
/** Monday of the week that contains the day. */
export const weekStart = (day: string) => addDays(day, -((utc(day).getUTCDay() + 6) % 7));
export const daysBetween = (from: string, to: string) => Math.round((utc(to).getTime() - utc(from).getTime()) / 86_400_000);
export function isRealDate(day: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(utc(day).getTime()) && iso(utc(day)) === day;
}
/** Position of a day within 2026–2036, from 0 to 1. */
export function decadeProgress(day: string) {
  return Math.min(1, Math.max(0, daysBetween("2026-01-01", day) / daysBetween("2026-01-01", "2037-01-01")));
}
