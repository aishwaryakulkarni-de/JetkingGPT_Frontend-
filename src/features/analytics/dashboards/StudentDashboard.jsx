import { useState, useEffect, useCallback } from "react";
import axios from "axios";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip,
  ResponsiveContainer, Legend,
  ComposedChart, Line, LineChart,
} from "recharts";
import { useSyncAnalyticsFilters } from "../hooks/useSyncAnalyticsFilters";
import { useDashboardFilters } from "../context/AnalyticsFilterContext";
import { API_BASE as API } from "../../../config";
import { toBranchOptions } from "../utils/branches";
import { filterBranchesByType, effectiveCentreIds, centreTypeLabel } from "../utils/centreTypes";
import { CentreTypeSelect } from "../components/CentreTypeSelect";
import { BatchSelect } from "../components/BatchSelect";
import { ExportButton, kpisToRows } from "../components/ExportButton";
import { useBatchFilter } from "../hooks/useBatchFilter";
import { DateRangePicker, expandMonthsFromDates, formatDateLabel, formatPeriodLabel, applyPeriodToSearchParams, effectiveDateRange, last12MonthRange } from "../components/DateRangePicker";
import { fmtAmountNum, amountUnitSub, fmtAmountRs } from "../utils/amountFormat";

// --- KPI Card ----------------------------------------------------------------
function KpiCard({ label, sub, value, red = false, accent = false, onClick }) {
  const clickable = typeof onClick === "function";
  return (
    <div
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={onClick}
      onKeyDown={clickable ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } } : undefined}
      title={clickable ? "View centre-wise details" : undefined}
      className={`flex flex-col items-center justify-center rounded-xl border px-3 py-3 text-center min-w-0 ${
        accent ? "bg-gray-100 border-blue-300" : "bg-white border-gray-200"
      } ${clickable ? "cursor-pointer hover:border-blue-400 hover:shadow-sm transition-colors" : ""}`}
    >
      <p className={`text-xs leading-tight mb-0.5 ${red ? "text-red-500" : "text-gray-500"}`}>{label}</p>
      {sub && <p className="text-gray-400 text-[10px] mb-1">{sub}</p>}
      <p className={`font-bold text-lg leading-tight ${red ? "text-red-500" : "text-gray-900"}`}>{value}</p>
    </div>
  );
}

// --- Multi-select (branch filter) --------------------------------------------
function MultiSelect({ label, options, selected, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const toggle = (val) => {
    onChange(selected.includes(val) ? selected.filter(v => v !== val) : [...selected, val]);
    setOpen(false);
    setQuery("");
  };
  const display = selected.length === 0 ? "All" : selected.length === 1
    ? (options.find(o => String(o.value) === String(selected[0]))?.label || selected[0])
    : `${selected.length} selected`;
  const q = query.trim().toLowerCase();
  const filtered = q ? options.filter((o) => String(o.label).toLowerCase().includes(q)) : options;
  const selectedItems = selected
    .map((v) => options.find((o) => String(o.value) === String(v)))
    .filter(Boolean);
  const remove = (val) => onChange(selected.filter((v) => String(v) !== String(val)));
  return (
    <div className="relative">
      <p className="text-gray-500 text-xs mb-1 font-semibold uppercase tracking-wider">{label}</p>
      <button onClick={() => { setOpen(v => !v); setQuery(""); }}
        className="flex items-center gap-2 bg-gray-100 border border-gray-300 hover:border-blue-500 rounded-lg px-3 py-2 text-sm text-gray-700 min-w-[160px] transition-colors">
        <span className="flex-1 text-left truncate">{display}</span>
        {selected.length > 0 && (
          <span
            role="button"
            title="Clear centre"
            onClick={(e) => { e.stopPropagation(); onChange([]); setOpen(false); setQuery(""); }}
            className="text-gray-400 hover:text-gray-700 text-base leading-none px-0.5"
          >×</span>
        )}
        <svg xmlns="http://www.w3.org/2000/svg" className={`w-4 h-4 text-gray-500 transition-transform ${open ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {selectedItems.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1 max-w-[240px]">
          {selectedItems.map((opt) => (
            <span key={opt.value} className="inline-flex items-center gap-1 max-w-full bg-blue-50 text-blue-800 border border-blue-200 rounded-full px-2 py-0.5 text-xs">
              <span className="truncate">{opt.label}</span>
              <button type="button" title={`Remove ${opt.label}`} onClick={() => remove(opt.value)} className="text-blue-600 hover:text-blue-900 leading-none">×</button>
            </span>
          ))}
        </div>
      )}
      {open && (
        <div className="absolute z-50 top-full mt-1 left-0 bg-white border border-gray-300 rounded-xl shadow-2xl min-w-[220px] max-h-64 overflow-y-auto">
          <div className="sticky top-0 bg-white border-b border-gray-200 p-2">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              placeholder="Search centre"
              className="w-full px-2 py-1.5 text-sm text-gray-700 border border-gray-300 rounded-md outline-none focus:border-blue-500"
            />
          </div>
          {filtered.map((opt) => (
            <label key={opt.value} className="flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-gray-100 text-sm text-gray-700">
              <input type="checkbox" checked={selected.includes(String(opt.value))} onChange={() => toggle(String(opt.value))} className="accent-blue-500 w-3.5 h-3.5" />
              <span className="truncate">{opt.label}</span>
            </label>
          ))}
          {filtered.length === 0 && (
            <p className="px-3 py-2 text-sm text-gray-400">No centres found</p>
          )}
        </div>
      )}
    </div>
  );
}

// --- Custom bar label --------------------------------------------------------
function BarLabel({ x, y, width, value, fill }) {
  if (!value) return null;
  return <text x={x + width + 4} y={y + 10} fill={fill || "#94a3b8"} fontSize={10}>{value}</text>;
}

function formatMonth(ym) {
  const [y, m] = String(ym || "").split("-").map(Number);
  if (!y || !m) return "";
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "short" });
}

function formatYm(ym) {
  const [y, m] = String(ym || "").split("-").map(Number);
  if (!y || !m) return "";
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
}

function monthKeyFromLabel(label) {
  const m = String(label || "").match(/^([A-Za-z]+)\s+(\d{4})$/);
  if (!m) return "";
  const dt = new Date(`${m[1]} 1, ${m[2]}`);
  if (Number.isNaN(dt.getTime())) return "";
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
}

function last12MonthKeys() {
  const { from, to } = last12MonthRange();
  const out = [];
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  let y = fy;
  let m = fm;
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

function shiftIsoYear(iso, years) {
  const [y, m, d] = String(iso || "").slice(0, 10).split("-");
  if (!y || !m || !d) return "";
  const year = Number(y) + years;
  const month = Number(m);
  const day = Number(d);
  const dim = new Date(year, month, 0).getDate();
  return `${year}-${m}-${String(Math.min(day, dim)).padStart(2, "0")}`;
}

function enrichComparisonRows(rows, periodMonths, fromDate, toDate) {
  const sorted = [...(periodMonths?.length ? periodMonths : last12MonthKeys())].sort();
  const from = fromDate ? String(fromDate).slice(0, 10) : "";
  const to = toDate ? String(toDate).slice(0, 10) : "";
  const showDates = Boolean(from || to);
  return (rows || []).map((r, i) => {
    const mk = r.month_key || monthKeyFromLabel(r.current_label) || monthKeyFromLabel(r.month) || (sorted.length === rows.length ? sorted[i] : "");
    const isDay = r.grain === "day" || /^\d{4}-\d{2}-\d{2}$/.test(String(mk));
    if (isDay && mk) {
      return {
        ...r,
        showDates: true,
        month_key: mk,
        axis_label: formatDateLabel(mk),
        current_label: formatDateLabel(mk),
        prev_label: formatDateLabel(shiftIsoYear(mk, -1)),
      };
    }
    if (!mk) {
      return {
        ...r,
        showDates,
        current_label: r.current_label || r.month || "",
        prev_label: r.prev_label || "",
        axis_label: r.month || r.current_label || "",
      };
    }
    const [y, mo] = mk.split("-");
    const prevKey = `${Number(y) - 1}-${mo}`;
    return {
      ...r,
      showDates: false,
      month_key: mk,
      month: formatMonth(mk),
      axis_label: formatMonth(mk),
      current_label: formatYm(mk),
      prev_label: formatYm(prevKey),
    };
  });
}

function ComparisonTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload || {};
  const curr = payload.find((p) => p.dataKey === "current_year");
  const prev = payload.find((p) => p.dataKey === "prev_year");
  const currLabel = row.current_label || formatYm(row.month_key) || row.month || "";
  const prevLabel = row.prev_label || (row.month_key ? formatYm(`${Number(String(row.month_key).slice(0, 4)) - 1}-${String(row.month_key).slice(5)}`) : "");
  const currVal = Number(curr?.value ?? 0);
  const prevVal = Number(prev?.value ?? 0);
  const delta = currVal - prevVal;
  const deltaPct = prevVal ? ((delta / prevVal) * 100) : null;
  const header = row.showDates ? (row.axis_label || currLabel) : (row.month || currLabel);
  return (
    <div className="bg-white border border-gray-200 rounded-lg px-3 py-2.5 shadow-md text-xs min-w-[180px]">
      <p className="text-gray-500 mb-1.5 font-medium">{header}</p>
      <p className="font-medium" style={{ color: "#3B5B7A" }}>{currLabel} : {currVal.toLocaleString("en-IN")}</p>
      <p className="font-medium" style={{ color: "#5FA8A0" }}>{prevLabel} : {prevVal.toLocaleString("en-IN")}</p>
      {deltaPct != null && (
        <p className={`mt-1.5 pt-1.5 border-t border-gray-100 ${delta >= 0 ? "text-green-700" : "text-red-600"}`}>
          {delta >= 0 ? "+" : ""}{delta.toLocaleString("en-IN")}
          {" "}({delta >= 0 ? "+" : ""}{deltaPct.toFixed(1)}% vs last year)
        </p>
      )}
    </div>
  );
}

function ComparisonLineChart({ data, height = 320, tickSize = 11 }) {
  const showDates = data.some((r) => r.showDates);
  const rotate = showDates || data.length > 12;
  const tickInterval = showDates && data.length > 14 ? Math.ceil(data.length / 12) - 1 : 0;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 16, right: 20, left: 4, bottom: rotate ? 28 : 8 }}>
        <XAxis
          dataKey={showDates ? "axis_label" : (data.length > 12 ? "current_label" : "month")}
          tick={{ fill: "#6b7280", fontSize: tickSize }}
          interval={tickInterval}
          angle={rotate ? -35 : 0}
          textAnchor={rotate ? "end" : "middle"}
          height={rotate ? 64 : 32}
        />
        <YAxis
          allowDecimals={false}
          tick={{ fill: "#6b7280", fontSize: tickSize }}
          width={48}
          tickFormatter={(v) => Number(v).toLocaleString("en-IN")}
        />
        <Tooltip
          content={<ComparisonTooltip />}
          cursor={{ stroke: "#94a3b8", strokeWidth: 1, strokeDasharray: "4 4" }}
        />
        <Legend
          wrapperStyle={{ paddingTop: 8 }}
          formatter={(v) => <span style={{ color: "#374151", fontSize: tickSize }}>{v}</span>}
        />
        <Line
          type="monotone"
          dataKey="current_year"
          name="This period"
          stroke="#3B5B7A"
          strokeWidth={2.5}
          dot={{ r: 4, fill: "#3B5B7A", strokeWidth: 0 }}
          activeDot={{ r: 7, fill: "#3B5B7A", stroke: "#ffffff", strokeWidth: 2 }}
        />
        <Line
          type="monotone"
          dataKey="prev_year"
          name={showDates ? "Same date last year" : "Same month last year"}
          stroke="#5FA8A0"
          strokeWidth={2.5}
          dot={{ r: 4, fill: "#5FA8A0", strokeWidth: 0 }}
          activeDot={{ r: 7, fill: "#5FA8A0", stroke: "#ffffff", strokeWidth: 2 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

// --- Expand Modal -------------------------------------------------------------
function ChartModal({ title, subtitle, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl flex flex-col overflow-hidden"
        style={{ maxHeight: "92vh" }}
        onClick={e => e.stopPropagation()}
      >
        {/* modal header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 flex-shrink-0">
          <div>
            <p className="text-gray-800 font-bold text-base">{title}</p>
            {subtitle && <p className="text-gray-400 text-xs mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-colors"
            title="Close (Esc)"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>
        {/* scrollable chart body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {children}
        </div>
      </div>
    </div>
  );
}

function fmtKpiCell(val, fmt) {
  if (val == null || val === "") return " - ";
  if (fmt === "lakhs") return fmtAmountRs(val);
  if (fmt === "pct") {
    const n = Number(val);
    return Number.isFinite(n) ? `${n.toFixed(1)}%` : " - ";
  }
  const n = Number(val);
  return Number.isFinite(n) ? n.toLocaleString("en-IN") : String(val);
}

function KpiDetailModal({ title, subtitle, note, loading, error, columns, rows, totals, onClose }) {
  return (
    <ChartModal title={title} subtitle={subtitle} onClose={onClose}>
      {note && <p className="text-gray-400 text-xs mb-3">{note}</p>}
      {loading ? (
        <div className="flex items-center justify-center h-40 text-gray-500 text-sm">Loading details...</div>
      ) : error ? (
        <div className="text-red-500 text-sm">{error}</div>
      ) : !rows?.length ? (
        <div className="flex items-center justify-center h-40 text-gray-400 text-sm">No data for the selected filters.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-200">
                <th className="py-2 pr-4 font-semibold">Centre</th>
                {(columns || []).map((col) => (
                  <th key={col.key} className="py-2 pl-4 text-right font-semibold">{col.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.centre} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-2 pr-4 text-gray-800">{row.centre}</td>
                  {(columns || []).map((col) => (
                    <td key={col.key} className="py-2 pl-4 text-right font-mono text-gray-700">
                      {fmtKpiCell(row[col.key], col.fmt)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {totals && (
              <tfoot>
                <tr className="border-t border-gray-200 font-semibold text-gray-900">
                  <td className="py-2.5 pr-4">Total</td>
                  {(columns || []).map((col) => (
                    <td key={col.key} className="py-2.5 pl-4 text-right font-mono">
                      {fmtKpiCell(totals[col.key], col.fmt)}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </ChartModal>
  );
}

// --- Expand button ------------------------------------------------------------
function ExpandBtn({ onClick }) {
  return (
    <button
      onClick={onClick}
      title="Expand chart"
      className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-gray-500 hover:text-blue-600 hover:bg-blue-50 border border-gray-200 hover:border-blue-300 transition-colors"
    >
      <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-5h-4m4 0v4m0-4l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"/>
      </svg>
      Expand
    </button>
  );
}

const ATT_PRESENT = "#5FA8A0";
const ATT_ABSENT = "#C96B5C";

function AttendanceTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  return (
    <div className="bg-white border border-gray-200 rounded-lg px-3 py-2 shadow-sm text-xs">
      <p className="font-semibold text-gray-800 mb-1">{row.centre}</p>
      <p className="text-gray-700 mb-1.5">
        Total students: {Number(row.total_students || 0).toLocaleString("en-IN")}
      </p>
      {payload.map((p) => (
        <p key={p.dataKey} className="leading-5" style={{ color: p.color || "#374151" }}>
          {p.name}: {Number(p.value).toFixed(1)}%
        </p>
      ))}
    </div>
  );
}

function AttendanceByCentreChart({ data, height, yWidth = 150 }) {
  const rows = data.map((r) => ({
    ...r,
    axisLabel: `${r.centre}  (${Number(r.total_students || 0).toLocaleString("en-IN")})`,
  }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart
        layout="vertical"
        data={rows}
        margin={{ top: 4, right: 56, left: 10, bottom: 4 }}
        barCategoryGap="28%"
        barGap={4}
      >
        <XAxis type="number" domain={[0, 100]} tick={{ fill: "#6b7280", fontSize: 11 }} unit="%" />
        <YAxis type="category" dataKey="axisLabel" width={yWidth} tick={{ fill: "#374151", fontSize: 11 }} />
        <Tooltip
          cursor={{ fill: "rgba(15, 23, 42, 0.04)" }}
          content={<AttendanceTooltip />}
        />
        <Legend
          wrapperStyle={{ paddingTop: 10 }}
          formatter={(v) => <span style={{ color: "#374151", fontSize: 11 }}>{v}</span>}
        />
        <Bar dataKey="present_pct" name="Present %" fill={ATT_PRESENT} radius={[0, 3, 3, 0]} maxBarSize={14}
          label={<BarLabel fill={ATT_PRESENT} />} />
        <Bar dataKey="absent_pct" name="Absent %" fill={ATT_ABSENT} radius={[0, 3, 3, 0]} maxBarSize={14}
          label={<BarLabel fill={ATT_ABSENT} />} />
      </BarChart>
    </ResponsiveContainer>
  );
}

// --- Main component ----------------------------------------------------------
export default function StudentDashboard({ active = true }) {
  const {
    filters, centreType, selBranches, setSelBranches,
    fromDate, setFromDate, toDate, setToDate,
    appliedFrom, setAppliedFrom, appliedTo, setAppliedTo,
    onCentreTypeChange,
  } = useDashboardFilters();
  const { selBatches, setSelBatches, batchOptions, hasCentres } = useBatchFilter(selBranches);
  const [data, setData]               = useState(null);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState(null);
  const [modal, setModal]             = useState(null); // "comparison" | "baddebt" | null
  const [kpiMetric, setKpiMetric]     = useState(null);
  const [kpiDetail, setKpiDetail]     = useState(null);
  const [kpiLoading, setKpiLoading]   = useState(false);
  const [kpiError, setKpiError]       = useState(null);

  const fetchData = useCallback(() => {
    setLoading(true); setError(null);
    const params = new URLSearchParams();
    const branchIds = effectiveCentreIds(filters.branches, selBranches, centreType);
    if (branchIds.length) params.set("branches", branchIds.join(","));
    applyPeriodToSearchParams(params, filters.months, appliedFrom, appliedTo);
    if (selBatches.length) params.set("batches", selBatches.join(","));
    axios.get(`${API}/analytics/student/data?${params}`)
      .then(({ data }) => { setData(data); setLoading(false); })
      .catch(err => { setError(err.response?.data?.detail || "Failed to load"); setLoading(false); });
  }, [selBranches, selBatches, centreType, appliedFrom, appliedTo, filters.months, filters.branches]);

  useEffect(() => { if (active) fetchData(); }, [fetchData, active]);

  useEffect(() => {
    if (!kpiMetric) {
      setKpiDetail(null);
      setKpiError(null);
      return;
    }
    setKpiLoading(true);
    setKpiError(null);
    const params = new URLSearchParams();
    params.set("metric", kpiMetric);
    const branchIds = effectiveCentreIds(filters.branches, selBranches, centreType);
    if (branchIds.length) params.set("branches", branchIds.join(","));
    applyPeriodToSearchParams(params, filters.months, appliedFrom, appliedTo);
    if (selBatches.length) params.set("batches", selBatches.join(","));
    axios.get(`${API}/analytics/student/kpi-detail?${params}`)
      .then(({ data }) => { setKpiDetail(data); setKpiLoading(false); })
      .catch((err) => {
        setKpiError(err.response?.data?.detail || "Failed to load details");
        setKpiLoading(false);
      });
  }, [kpiMetric, selBranches, selBatches, centreType, appliedFrom, appliedTo, filters.months, filters.branches]);

  const applyFilters = () => {
    if (fromDate === appliedFrom && toDate === appliedTo) fetchData();
    else {
      setAppliedFrom(fromDate);
      setAppliedTo(toDate);
    }
  };

  const { from: periodFrom, to: periodTo } = effectiveDateRange(appliedFrom, appliedTo);
  const assistantMonths = expandMonthsFromDates(filters.months, periodFrom, periodTo);
  useSyncAnalyticsFilters(
    effectiveCentreIds(filters.branches, selBranches, centreType),
    assistantMonths,
  );

  const periodLabel = formatPeriodLabel(fromDate, toDate);
  const branchLabel = centreTypeLabel(centreType, selBranches.length);

  const typedBranches = filterBranchesByType(filters.branches, centreType);
  const branchOptions = toBranchOptions(typedBranches);

  const kpis = data?.kpis || {};
  const comparisonData = [...enrichComparisonRows(data?.monthly_comparison || [], assistantMonths, periodFrom, periodTo)]
    .sort((a, b) => String(a.month_key || "").localeCompare(String(b.month_key || "")));
  const attendanceByCentre = data?.attendance_by_centre || [];

  return (
    <div className="h-full flex flex-col bg-gray-50 overflow-auto" data-dashboard-export>
      {/* -- Header -- */}
      <div className="flex-shrink-0 bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-gray-900 font-bold text-lg">Student Dashboard</h2>
          <p className="text-gray-500 text-xs mt-0.5">
            Period: <span className="text-gray-700">{periodLabel}</span>
            &nbsp;-&nbsp;<span className="text-gray-700">{branchLabel}</span>
          </p>
        </div>
        <div className="flex items-end gap-4 flex-wrap">
          <CentreTypeSelect value={centreType} onChange={onCentreTypeChange} />
          <MultiSelect label="Centre" options={branchOptions} selected={selBranches} onChange={setSelBranches} />
          <BatchSelect options={batchOptions} selected={selBatches} onChange={setSelBatches} disabled={!hasCentres} />
          <DateRangePicker months={filters.months} fromVal={fromDate} toVal={toDate}
            onFromChange={setFromDate} onToChange={setToDate} />
          <button onClick={applyFilters}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-gray-900 text-sm rounded-lg font-medium transition-colors">
            Apply
          </button>
          <ExportButton
            fileStem="student-dashboard"
            disabled={loading || !!error}
            sections={[
              { title: "KPIs", rows: kpisToRows(kpis, ["net_active_students"]) },
              { title: "Attendance by centre", rows: attendanceByCentre },
              { title: "New vs previous students", rows: comparisonData },
              { title: "Dropout and bad debt by centre", rows: data?.bad_debt_chart || [] },
              { title: "Quarterly revenue and student count", rows: data?.quarterly_data || [] },
            ]}
          />
        </div>
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center gap-3 text-gray-500">
            <span className="w-8 h-8 border-2 border-gray-300 border-t-blue-400 rounded-full animate-spin" />
            Loading student data...
          </div>
        </div>
      ) : error ? (
        <div className="flex-1 flex items-center justify-center text-red-500 text-sm">{error}</div>
      ) : (
        <div className="flex-1 overflow-auto p-6 space-y-5">

          {/* -- KPI Row 1 -- */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            <KpiCard accent label="Total Students" sub="(count)" value={kpis.total_students?.toLocaleString() ?? " - "} onClick={() => setKpiMetric("total_students")} />
            <KpiCard label="New Students" sub="(count)" value={kpis.new_students?.toLocaleString() ?? " - "} onClick={() => setKpiMetric("new_students")} />
            <KpiCard label="Previous Students" sub="(count)" value={kpis.prev_students?.toLocaleString() ?? " - "} onClick={() => setKpiMetric("prev_students")} />
            <KpiCard red label="Previous Bad Debt / Dropouts" sub="(count)" value={kpis.prev_dropout_count?.toLocaleString() ?? " - "} onClick={() => setKpiMetric("prev_dropout")} />
            <KpiCard red label="Previous Bad Debt / Dropouts" sub={amountUnitSub(kpis.prev_dropout_lakhs, { parens: true })} value={fmtAmountNum(kpis.prev_dropout_lakhs)} onClick={() => setKpiMetric("prev_dropout")} />
            <KpiCard label="Bad Debt / Dropouts Recovered" sub="(Count)" value={kpis.recovered_count?.toLocaleString() ?? " - "} onClick={() => setKpiMetric("recovered")} />
            <KpiCard label="Bad Debt / Dropouts Recovered" sub={amountUnitSub(kpis.recovered_lakhs, { parens: true })} value={fmtAmountNum(kpis.recovered_lakhs)} onClick={() => setKpiMetric("recovered")} />
          </div>

          {/* -- KPI Row 2 -- */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <KpiCard red label="New Dropouts" sub="(count)" value={kpis.new_dropout_count?.toLocaleString() ?? " - "} onClick={() => setKpiMetric("new_dropout")} />
            <KpiCard red label="New Dropouts" sub={amountUnitSub(kpis.new_dropout_lakhs, { parens: true })} value={fmtAmountNum(kpis.new_dropout_lakhs)} onClick={() => setKpiMetric("new_dropout")} />
            <KpiCard label="New Dropouts Recovered" sub="(Count)" value={kpis.new_recovered_count?.toLocaleString() ?? " - "} onClick={() => setKpiMetric("new_recovered")} />
            <KpiCard label="New Dropouts Recovered" sub={amountUnitSub(kpis.new_recovered_lakhs, { parens: true })} value={fmtAmountNum(kpis.new_recovered_lakhs)} onClick={() => setKpiMetric("new_recovered")} />
          </div>

          {/* -- KPI Row 3: current batch / capacity snapshot -- */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <KpiCard accent label="No. of Batches Active / Running" sub="(count)" value={kpis.active_batches?.toLocaleString() ?? " - "} onClick={() => setKpiMetric("active_batches")} />
            <KpiCard accent label="No. of Batch Delays" sub="(count)" value={kpis.batch_delays?.toLocaleString() ?? " - "} onClick={() => setKpiMetric("batch_delays")} />
            <KpiCard accent label="Capacity Utilization %" sub="%" value={kpis.capacity_util != null ? `${Number(kpis.capacity_util).toFixed(1)}%` : " - "} onClick={() => setKpiMetric("capacity_util")} />
          </div>

          {/* -- Charts -- */}
          <div className="space-y-4">

            <div className="bg-white border border-gray-200 rounded-xl p-5">
              <div className="flex items-start mb-3">
                <div>
                  <p className="text-gray-700 font-semibold text-sm">Centre Attendance Tracking</p>
                  <p className="text-gray-400 text-xs mt-0.5">
                    Centre-wise Total students, Present %, and Absent %. Batch and date filters still apply.
                  </p>
                </div>
                <ExpandBtn onClick={() => setModal("attendance")} />
              </div>
              {attendanceByCentre.length ? (
                <div className="overflow-y-auto" style={{ maxHeight: 420 }}>
                  <AttendanceByCentreChart
                    data={attendanceByCentre}
                    height={Math.max(280, attendanceByCentre.length * 48)}
                    yWidth={160}
                  />
                </div>
              ) : <div className="h-48 flex items-center justify-center text-gray-400 text-sm">No attendance data</div>}
            </div>

            {/* New Student vs Previous Year  -  Line */}
            <div className="bg-white border border-gray-200 rounded-xl p-5">
              <div className="flex items-start mb-3">
                <div>
                  <p className="text-gray-700 font-semibold text-sm">New Student Vs Previous Student Comparison</p>
                  <p className="text-gray-400 text-xs mt-0.5">
                    {appliedFrom || appliedTo
                      ? `${formatDateLabel(appliedFrom) || "Start"} - ${formatDateLabel(appliedTo) || "End"} vs same dates last year`
                      : "This period vs same month last year (student count)"}
                  </p>
                </div>
                <ExpandBtn onClick={() => setModal("comparison")} />
              </div>
              {comparisonData.length ? (
                <ComparisonLineChart data={comparisonData} height={320} />
              ) : <div className="h-48 flex items-center justify-center text-gray-400 text-sm">No data</div>}
            </div>

            {/* Bad Debt & Dropout by Centre  -  Horizontal Grouped Bar */}
            <div className="bg-white border border-gray-200 rounded-xl p-5">
              <div className="flex items-start mb-3">
                <div>
                  <p className="text-gray-700 font-semibold text-sm">Dropout &amp; Bad Debt by Centre</p>
                  <p className="text-gray-400 text-xs mt-0.5">(Amount in Lakhs)</p>
                </div>
                <ExpandBtn onClick={() => setModal("baddebt")} />
              </div>
              {data?.bad_debt_chart?.length ? (
                <div className="overflow-y-auto" style={{ maxHeight: 380 }}>
                  <ResponsiveContainer width="100%" height={Math.max(320, data.bad_debt_chart.length * 54)}>
                    <BarChart
                      layout="vertical"
                      data={data.bad_debt_chart}
                      margin={{ top: 4, right: 74, left: 10, bottom: 4 }}
                      barCategoryGap="28%"
                      barGap={4}
                    >
                      <XAxis type="number" tick={{ fill: "#6b7280", fontSize: 11 }} />
                      <YAxis type="category" dataKey="centre" width={130} tick={{ fill: "#374151", fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{ background: "#ffffff", border: "1px solid #e5e7eb", borderRadius: 8 }}
                        formatter={(v, name) => [`${v} L`, name]}
                      />
                      <Legend wrapperStyle={{ paddingTop: 10 }}
                        formatter={v => <span style={{ color: "#374151", fontSize: 11 }}>{v}</span>} />
                      <Bar dataKey="recovered_lakhs" name="Bad Debt &amp; Dropout Recovered" fill="#8A6F8E" radius={[0,3,3,0]}
                        label={<BarLabel fill="#8A6F8E" />} />
                      <Bar dataKey="dropout_lakhs" name="Bad Debt &amp; Dropout" fill="#C96B5C" radius={[0,3,3,0]}
                        label={<BarLabel fill="#C96B5C" />} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : <div className="h-48 flex items-center justify-center text-gray-400 text-sm">No data</div>}
            </div>

          </div>

          {/* -- Modals -- */}
          {modal === "attendance" && attendanceByCentre.length > 0 && (
            <ChartModal
              title="Centre Attendance Tracking"
              subtitle="Centre-wise Total students, Present %, and Absent %"
              onClose={() => setModal(null)}
            >
              <AttendanceByCentreChart
                data={attendanceByCentre}
                height={Math.max(480, attendanceByCentre.length * 52)}
                yWidth={180}
              />
            </ChartModal>
          )}

          {modal === "comparison" && comparisonData.length > 0 && (
            <ChartModal
              title="New Student Vs Previous Student Comparison"
              subtitle={appliedFrom || appliedTo
                ? `${formatDateLabel(appliedFrom) || "Start"} - ${formatDateLabel(appliedTo) || "End"} vs same dates last year`
                : "This period vs same month last year (student count)"}
              onClose={() => setModal(null)}
            >
              <ComparisonLineChart data={comparisonData} height={420} tickSize={12} />
            </ChartModal>
          )}

          {modal === "baddebt" && data?.bad_debt_chart?.length && (
            <ChartModal
              title="Dropout &amp; Bad Debt by Centre"
              subtitle="(Amount in Lakhs)"
              onClose={() => setModal(null)}
            >
              <ResponsiveContainer width="100%" height={Math.max(520, data.bad_debt_chart.length * 62)}>
                <BarChart
                  layout="vertical"
                  data={data.bad_debt_chart}
                  margin={{ top: 4, right: 80, left: 14, bottom: 4 }}
                  barCategoryGap="28%"
                  barGap={5}
                >
                  <XAxis type="number" tick={{ fill: "#6b7280", fontSize: 12 }} />
                  <YAxis type="category" dataKey="centre" width={160} tick={{ fill: "#374151", fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{ background: "#ffffff", border: "1px solid #e5e7eb", borderRadius: 8 }}
                    formatter={(v, name) => [`${v} L`, name]}
                  />
                  <Legend wrapperStyle={{ paddingTop: 12 }}
                    formatter={v => <span style={{ color: "#374151", fontSize: 12 }}>{v}</span>} />
                  <Bar dataKey="recovered_lakhs" name="Bad Debt &amp; Dropout Recovered" fill="#8A6F8E" radius={[0,4,4,0]}
                    label={<BarLabel fill="#8A6F8E" />} />
                  <Bar dataKey="dropout_lakhs" name="Bad Debt &amp; Dropout" fill="#C96B5C" radius={[0,4,4,0]}
                    label={<BarLabel fill="#C96B5C" />} />
                </BarChart>
              </ResponsiveContainer>
            </ChartModal>
          )}

          {/* -- Quarterly Revenue & Student Count -- */}
          <div className="bg-white border border-gray-200 rounded-xl p-5">
            <p className="text-gray-700 font-semibold text-sm mb-1">Quarterly Revenue &amp; Student Count</p>
            <p className="text-gray-400 text-xs mb-4">in Lakhs &nbsp;-&nbsp; Student Count</p>
            {data?.quarterly_data?.length ? (
              <ResponsiveContainer width="100%" height={300}>
                <ComposedChart data={data.quarterly_data} margin={{ top: 10, right: 60, left: 10, bottom: 5 }}>
                  <XAxis dataKey="quarter" tick={{ fill: "#6b7280", fontSize: 11 }} />
                  <YAxis
                    yAxisId="revenue"
                    orientation="left"
                    tick={{ fill: "#6b7280", fontSize: 11 }}
                    tickFormatter={v => v.toFixed(0)}
                    label={{ value: "Revenue (in Lakhs)", angle: -90, position: "insideLeft", fill: "#6b7280", fontSize: 11, dy: 60 }}
                  />
                  <YAxis
                    yAxisId="students"
                    orientation="right"
                    tick={{ fill: "#6b7280", fontSize: 11 }}
                    tickFormatter={v => v.toLocaleString()}
                    label={{ value: "Student Count", angle: 90, position: "insideRight", fill: "#6b7280", fontSize: 11, dy: -50 }}
                  />
                  <Tooltip
                    contentStyle={{ background: "#ffffff", border: "1px solid #e5e7eb", borderRadius: 8 }}
                    labelStyle={{ color: "#111827", fontWeight: 600 }}
                    formatter={(v, name) =>
                      name === "Revenue (L)" ? [`Rs ${v} L`, name] : [v.toLocaleString(), name]
                    }
                  />
                  <Legend
                    wrapperStyle={{ paddingTop: 12 }}
                    formatter={v => <span style={{ color: "#374151", fontSize: 11 }}>{v}</span>}
                  />
                  <Bar yAxisId="revenue" dataKey="revenue_lakhs" name="Revenue (L)"
                    fill="#3B5B7A" radius={[4, 4, 0, 0]} maxBarSize={48}
                    label={{ position: "top", fill: "#3B5B7A", fontSize: 9, formatter: v => v }}
                  />
                  <Line yAxisId="students" dataKey="student_count" name="Student Count"
                    type="monotone" stroke="#5FA8A0" strokeWidth={2.5}
                    dot={{ fill: "#5FA8A0", r: 4 }} activeDot={{ r: 6 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-48 flex items-center justify-center text-gray-400 text-sm">No data</div>
            )}
          </div>

          <p className="text-gray-400 text-xs italic">* Data sourced from LMS database</p>
        </div>
      )}

      {kpiMetric && (
        <KpiDetailModal
          title={kpiDetail?.title || "KPI details"}
          subtitle={`${periodLabel}  -  ${branchLabel}`}
          note={kpiDetail?.note}
          loading={kpiLoading}
          error={kpiError}
          columns={kpiDetail?.columns}
          rows={kpiDetail?.rows}
          totals={kpiDetail?.totals}
          onClose={() => setKpiMetric(null)}
        />
      )}
    </div>
  );
}
