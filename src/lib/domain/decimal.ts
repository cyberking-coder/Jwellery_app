import Decimal from "decimal.js";

/**
 * All money and weight arithmetic goes through Decimal. Values are stored as
 * strings so nothing ever passes through a binary float.
 * Rounding is half-up: 3 decimals for grams, 2 decimals for rupees.
 */
export const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type Dec = Decimal;
export type Num = string | number | Decimal;

export const ZERO = new D(0);
export const dec = (v: Num | undefined | null): Dec => {
  if (v === undefined || v === null || v === "") return new D(0);
  try { return new D(v); } catch { return new D(0); }
};
export const sum = (vs: Num[]): Dec => vs.reduce<Dec>((a, v) => a.plus(dec(v)), new D(0));
export const grams = (v: Num) => dec(v).toDecimalPlaces(3).toFixed(3);
export const rupees = (v: Num) => dec(v).toDecimalPlaces(2).toFixed(2);

export interface FineResult { gross: string; purity: string; fine: string; fineExact: string; alloy: string; rounded: boolean }

/** Fine = Gross × Purity ÷ 100. Alloy = Gross − Fine. The exact value is kept so rounding is never silent. */
export function calcFine(gross: Num, purity: Num): FineResult {
  const g = dec(gross), exact = g.times(dec(purity)).div(100), fine = exact.toDecimalPlaces(3);
  return {
    gross: g.toFixed(3), purity: dec(purity).toString(), fine: fine.toFixed(3),
    fineExact: exact.toString(), alloy: g.minus(fine).toFixed(3), rounded: !exact.equals(fine),
  };
}

const group = (int: string) => {
  // Indian digit grouping: 12,34,567
  if (int.length <= 3) return int;
  return int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + int.slice(-3);
};
const fmt = (v: Num, dp: number) => {
  const d = dec(v).toDecimalPlaces(dp), [i, f] = d.abs().toFixed(dp).split(".");
  return `${d.isNegative() && !d.isZero() ? "−" : ""}${group(i)}${f ? "." + f : ""}`;
};
export const fmtG = (v: Num) => `${fmt(v, 3)} g`;
export const fmtNum = (v: Num, dp = 3) => fmt(v, dp);
export const fmtINR = (v: Num) => { const s = fmt(v, 2).replace(/\.00$/, ""); return s.startsWith("−") ? `−₹${s.slice(1)}` : `₹${s}`; };
export const fmtPct = (v: Num) => `${dec(v).toString()}%`;
