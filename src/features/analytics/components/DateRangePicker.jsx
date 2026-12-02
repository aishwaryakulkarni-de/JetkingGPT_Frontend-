/** Calendar From/To date picker used by analytics dashboard filters. */
import { useEffect, useState } from "react";

function monthEnd(ym) {
  const [y, m] = String(ym).split("-").map(Number);
  if (!y || !m) return "";
  const d = new Date(y, m, 0);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function isoToDmy(iso) {
  if (!iso) return "";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  if (!y || !m || !d) return iso;
  return `${d.padStart(2, "0")}/${m.padStart(2, "0")}/${y}`;
}

function dmyToIso(text) {
  const match = String(text || "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return "";
  const dd = Number(match[1]);
  const mm = Number(match[2]);
  const yyyy = Number(match[3]);
  const dt = new Date(yyyy, mm - 1, dd);
  if (dt.getFullYear() !== yyyy || dt.getMonth() !== mm - 1 || dt.getDate() !== dd) return "";
  return `${yyyy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

export function formatDateLabel(iso) {
  if (!iso) return "";
  const formatted = isoToDmy(iso);
  return formatted || iso;
}

/** Calendar date in Asia/Kolkata, independent of the browser or server OS timezone. */
export function todayIstIso(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Rolling last 12 months: same IST date last year through today (IST). */
export function last12MonthRange(now = new Date()) {
  const to = todayIstIso(now);
  const [y, m, d] = to.split("-").map(Number);
  let fromDay = d;
  const probe = new Date(y - 1, m - 1, fromDay);
  if (probe.getMonth() !== m - 1) fromDay = 28;
  const from = `${y - 1}-${String(m).padStart(2, "0")}-${String(fromDay).padStart(2, "0")}`;
  return { from, to };
}

export function formatPeriodLabel(fromDate, toDate) {
  if (fromDate || toDate) {
    return [formatDateLabel(fromDate) || "Start", formatDateLabel(toDate) || "End"].join("  -  ");
  }
  const { from, to } = last12MonthRange();
  return `${formatDateLabel(from)}  -  ${formatDateLabel(to)}`;
}

/** Convert From/To calendar dates to YYYY-MM keys the analytics APIs already accept. */
export function expandMonthsFromDates(allMonths, fromDate, toDate) {
  const from = fromDate ? String(fromDate).slice(0, 7) : "";
  const to = toDate ? String(toDate).slice(0, 7) : "";
  const sorted = [...(allMonths || [])].sort((a, b) => String(a.value).localeCompare(String(b.value)));
  if (!from && !to) return [];
  // One date only = that month. Do not fill the other end through latest/earliest.
  if (from && !to) return sorted.filter((m) => m.value === from).map((m) => m.value);
  if (!from && to) return sorted.filter((m) => m.value === to).map((m) => m.value);
  const fromKey = from <= to ? from : to;
  const toKey = from <= to ? to : from;
  return sorted.filter((m) => m.value >= fromKey && m.value <= toKey).map((m) => m.value);
}

/** Empty From/To means the rolling last-12 IST window, not "let the server guess today". */
export function effectiveDateRange(appliedFrom, appliedTo) {
  if (appliedFrom || appliedTo) {
    return { from: appliedFrom || "", to: appliedTo || "" };
  }
  return last12MonthRange();
}

export function applyPeriodToSearchParams(params, allMonths, appliedFrom, appliedTo) {
  const { from, to } = effectiveDateRange(appliedFrom, appliedTo);
  const months = expandMonthsFromDates(allMonths, from, to);
  if (months.length) params.set("months", months.join(","));
  if (from) params.set("date_from", from);
  if (to) params.set("date_to", to);
  return { from, to, months };
}

export function periodQueryParams(allMonths, appliedFrom, appliedTo) {
  const { from, to } = effectiveDateRange(appliedFrom, appliedTo);
  const months = expandMonthsFromDates(allMonths, from, to);
  const params = {};
  if (months.length) params.months = months.join(",");
  if (from) params.date_from = from;
  if (to) params.date_to = to;
  return { from, to, months, params };
}

function DateField({ value, min, max, onChange, className }) {
  const [text, setText] = useState(() => isoToDmy(value));
  useEffect(() => {
    setText(isoToDmy(value));
  }, [value]);

  const applyIso = (iso) => {
    if (!iso) {
      onChange("");
      setText("");
      return;
    }
    let next = iso;
    if (min && next < min) next = min;
    if (max && next > max) next = max;
    onChange(next);
    setText(isoToDmy(next));
  };

  return (
    <div className="relative">
      <input
        type="text"
        inputMode="numeric"
        placeholder="dd/mm/yyyy"
        value={text}
        onChange={(e) => {
          const next = e.target.value.replace(/[^\d/]/g, "").slice(0, 10);
          setText(next);
          const iso = dmyToIso(next);
          if (iso && (!min || iso >= min) && (!max || iso <= max)) onChange(iso);
        }}
        onBlur={() => {
          if (!String(text).trim()) {
            applyIso("");
            return;
          }
          const iso = dmyToIso(text);
          if (iso) applyIso(iso);
          else setText(isoToDmy(value));
        }}
        className={`${className} w-[138px] pr-8`}
      />
      <input
        type="date"
        value={value || ""}
        min={min}
        max={max}
        onChange={(e) => applyIso(e.target.value)}
        className="absolute right-1 top-1/2 -translate-y-1/2 w-7 h-7 opacity-0 cursor-pointer"
        aria-label="Open calendar"
      />
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 20 20"
        fill="currentColor"
        className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500"
      >
        <path
          fillRule="evenodd"
          d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm-3 7h14v7a1 1 0 01-1 1H4a1 1 0 01-1-1V9z"
          clipRule="evenodd"
        />
      </svg>
    </div>
  );
}

export function DateRangePicker({
  label = "Receipt Month",
  months = [],
  fromVal,
  toVal,
  onFromChange,
  onToChange,
  compact = false,
}) {
  const sorted = [...months].sort((a, b) => String(a.value).localeCompare(String(b.value)));
  const min = sorted[0]?.value ? `${sorted[0].value}-01` : "2024-01-01";
  const last = sorted[sorted.length - 1]?.value;
  const max = last ? monthEnd(last) : todayIstIso();
  const inputClass = compact
    ? "bg-gray-100 border border-gray-300 hover:border-blue-500 rounded-lg px-2 py-1.5 text-xs text-gray-700 focus:outline-none focus:border-blue-500 transition-colors"
    : "bg-gray-100 border border-gray-300 hover:border-blue-500 rounded-lg px-3 py-2 text-sm text-gray-700 focus:outline-none focus:border-blue-500 transition-colors";

  return (
    <div>
      {label && (
        <p className="text-gray-500 text-xs mb-1 font-semibold uppercase tracking-wider">{label}</p>
      )}
      <div className="flex items-end gap-2">
        <div>
          <p className="text-gray-400 text-[10px] mb-0.5">From</p>
          <DateField
            value={fromVal || ""}
            min={min}
            max={toVal || max}
            onChange={onFromChange}
            className={inputClass}
          />
        </div>
        <div>
          <p className="text-gray-400 text-[10px] mb-0.5">To</p>
          <DateField
            value={toVal || ""}
            min={fromVal || min}
            max={max}
            onChange={onToChange}
            className={inputClass}
          />
        </div>
      </div>
    </div>
  );
}
