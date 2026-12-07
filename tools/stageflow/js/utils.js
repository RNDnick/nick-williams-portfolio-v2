// Small shared helpers: ids, dates, money and HTML escaping.

export function uid(prefix = "x") {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** Escape text before putting it in an HTML template. Use for every user-supplied value. */
export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ---- Dates (all dates are plain "YYYY-MM-DD" strings, in local time) ----

const pad = (n) => String(n).padStart(2, "0");
const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (iso) => new Date(`${iso}T00:00:00`);

export const todayISO = () => toISO(new Date());

export function addDays(iso, n) {
  const d = parse(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);

export function fmtDate(iso, withYear = false) {
  if (!iso) return "—";
  return parse(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}) });
}

export function relDays(iso) {
  const n = daysBetween(todayISO(), iso);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

export const money = (n) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 }).format(Number(n) || 0);

export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
