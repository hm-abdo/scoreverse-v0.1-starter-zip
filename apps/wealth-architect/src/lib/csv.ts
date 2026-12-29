import { isRealDate } from "./dates";

/** Parses CSV text with quoted fields. The delimiter is the most frequent of , ; and tab in the header line. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const header = clean.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = [",", ";", "\t"].map((d) => [d, header.split(d).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const endRow = () => {
    row.push(field.trim());
    if (row.some((cell) => cell !== "")) rows.push(row);
    row = [];
    field = "";
  };
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i]!;
    if (quoted) {
      if (c !== '"') field += c;
      else if (clean[i + 1] === '"') { field += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && field.trim() === "") { quoted = true; field = ""; }
    else if (c === delimiter) { row.push(field.trim()); field = ""; }
    else if (c === "\n") endRow();
    else if (c !== "\r") field += c;
  }
  if (field !== "" || row.length) endRow();
  return rows;
}

export function toCsv(rows: (string | number | null)[][]) {
  return rows
    .map((row) =>
      row.map((cell) => {
        let s = String(cell ?? "");
        // Spreadsheets run cells that start with these characters as formulas.
        if (typeof cell === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
        return /[",\n\r;]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
      }).join(","),
    )
    .join("\r\n");
}

export type DecimalMark = "." | ",";

/** Guesses the decimal mark from values where it is unambiguous; "1,234" alone is not. */
export function detectDecimal(values: string[]): DecimalMark {
  let comma = 0;
  let dot = 0;
  for (const v of values) {
    const s = v.replace(/[^\d.,]/g, "");
    const last = Math.max(s.lastIndexOf(","), s.lastIndexOf("."));
    if (last < 0) continue;
    const other = s[last] === "," ? "." : ",";
    const decisive = s.length - last - 1 !== 3 || s.includes(other);
    if (decisive && s.split(s[last]!).length === 2) s[last] === "," ? comma++ : dot++;
  }
  return comma > dot ? "," : ".";
}

export function parseNumber(text: string, decimal: DecimalMark): number | null {
  const negative = /^\s*\(.*\)\s*$/.test(text) || /^[^\d]*[-−]/.test(text) || /[-−]\s*$/.test(text);
  let s = text.replace(/[^\d.,]/g, "");
  s = decimal === "," ? s.replaceAll(".", "").replace(",", ".") : s.replaceAll(",", "");
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return negative ? -n : n;
}

/** Accepts 2026-03-31, 31/03/2026, 31-03-2026 and 31.03.2026 (day first, as in Morocco). */
export function parseDay(text: string): string | null {
  const t = text.trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(t);
  let parts = m ? [m[1]!, m[2]!, m[3]!] : null;
  if (!parts) {
    m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?: .*)?$/.exec(t);
    if (m) parts = [m[3]!.length === 2 ? `20${m[3]}` : m[3]!, m[2]!, m[1]!];
  }
  if (!parts) return null;
  const day = `${parts[0]}-${parts[1]!.padStart(2, "0")}-${parts[2]!.padStart(2, "0")}`;
  return isRealDate(day) ? day : null;
}
