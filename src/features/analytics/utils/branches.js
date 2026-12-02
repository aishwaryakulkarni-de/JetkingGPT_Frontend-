/** Centres that must show full names in branch dropdowns (easy to tell apart). */
const FULL_NAME_CENTRES = new Set([
  "Jetking Dadar Learning Centre",
  "Jetking New Dadar Learning Centre",
]);

export function branchDropdownLabel(name) {
  if (!name) return "";
  if (FULL_NAME_CENTRES.has(name)) return name;
  return name
    .replace(/^Jetking /, "")
    .replace(/ Learning Centre$/, "")
    .replace(/ Learning Center$/, "");
}

/** `{ value, label }` options for dashboard MultiSelect components. */
export function toBranchOptions(branches) {
  return (branches || []).map((b) => ({
    value: String(b.id),
    label: branchDropdownLabel(b.name),
  }));
}
