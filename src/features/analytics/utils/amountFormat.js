/** API amount KPIs are in lakhs. Always display them in lakhs. */

export function amountFromLakhs(n) {
  if (n == null || n === "") return null;
  const lakhs = Number(n);
  if (!Number.isFinite(lakhs)) return null;
  return { value: lakhs, unit: "lakhs", short: "L" };
}

export function fmtAmountNum(n) {
  const a = amountFromLakhs(n);
  if (!a) return " - ";
  return a.value.toFixed(2);
}

export function fmtAmountRs(n) {
  const a = amountFromLakhs(n);
  if (!a) return " - ";
  return `Rs ${a.value.toFixed(2)} ${a.short}`;
}

export function amountUnitSub(n, { parens = false } = {}) {
  const a = amountFromLakhs(n);
  if (!a) return "";
  const s = `in ${a.unit}`;
  return parens ? `(${s})` : s;
}
