export function money(value: number, currency = "MAD", digits = 0) {
  return `${number(value, digits)} ${currency}`;
}
export function number(value: number, digits = 0) {
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 0, maximumFractionDigits: digits }).format(value === 0 ? 0 : value);
}
export function compact(value: number) {
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}
export function percent(ratio: number, digits = 0) {
  return `${number(ratio * 100, digits)}%`;
}
export function signedPercent(ratio: number, digits = 1) {
  return `${ratio > 0 ? "+" : ""}${percent(ratio, digits)}`;
}
export function price(value: number) {
  return number(value, value >= 1000 ? 2 : value >= 1 ? 4 : 8);
}
export function date(day: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${day.slice(0, 10)}T00:00:00Z`));
}
export function month(value: string, style: "short" | "long" = "short") {
  return new Intl.DateTimeFormat("en-GB", { month: style, year: style === "long" ? "numeric" : "2-digit", timeZone: "UTC" }).format(new Date(`${value.slice(0, 7)}-01T00:00:00Z`));
}
export function hours(minutes: number) {
  return `${number(minutes / 60, 1)} h`;
}
export function bytes(size: number) {
  return size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${number(size / 1024 / 1024, 1)} MB`;
}
export const plural = (n: number, one: string, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;
