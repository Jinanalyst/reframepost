import { fmtMoney, fmtInt, type ContentRow } from "./core.ts";

export const metrics = [
  "Impressions", "Click-through rate", "Leads / 1k impressions",
  "Purchases / 1k impressions", "Revenue / 1k impressions"
];
export function values(row: ContentRow) {
  const per = (n: number | null, scale = 1000) =>
    row.impressions && n !== null ? n * scale / row.impressions : null;
  return [row.impressions, per(row.clicks, 100), per(row.leads), per(row.purchases), per(row.revenue)];
}
export function display(i: number, n: number | null, diff = false) {
  if (n === null) return "—";
  const unit = i === 1 ? (diff ? " pp" : "%") : "";
  const v = Math.abs(n);
  const amount = i === 0 ? fmtInt(v) : i === 4 ? fmtMoney(Math.round(v)) : v.toFixed(2);
  const small = v > 0 && v < (i === 4 ? .5 : .005);
  return (n < 0 ? "−" : diff && n > 0 ? "+" : "") +
    (small ? (i === 4 ? "<$0.01" : "<0.01") : amount) + unit;
}
export function compare(a: ContentRow, b: ContentRow) {
  if (a.id === b.id) throw new Error("Choose distinct links");
  const left = values(a), right = values(b);
  return left.map((x,i) => {
    const y = right[i];
    return { x, y, change: x === null || y === null ? null : y - x };
  });
}
