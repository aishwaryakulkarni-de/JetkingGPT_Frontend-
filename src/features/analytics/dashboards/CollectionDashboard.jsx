import { useState, useEffect, useCallback } from "react";
import axios from "axios";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  Cell, PieChart, Pie, Legend,
} from "recharts";

// Palette gradient: interpolate from slate (#3B5B7A) to teal (#5FA8A0) by rank
function greenGradient(index, total) {
  const t = total <= 1 ? 0 : index / (total - 1);
  const r = Math.round(59  + (95  - 59)  * t);
  const g = Math.round(91  + (168 - 91)  * t);
  const b = Math.round(122 + (160 - 122) * t);
  return `rgb(${r},${g},${b})`;
}
import { API_BASE as API } from "../../../config";
import { useSyncAnalyticsFilters } from "../hooks/useSyncAnalyticsFilters";
import { useDashboardFilters } from "../context/AnalyticsFilterContext";
import { toBranchOptions } from "../utils/branches";
import { filterBranchesByType, effectiveCentreIds, centreTypeLabel } from "../utils/centreTypes";
import { CentreTypeSelect } from "../components/CentreTypeSelect";
import { BatchSelect } from "../components/BatchSelect";
import { ExportButton, kpisToRows } from "../components/ExportButton";
import { useBatchFilter } from "../hooks/useBatchFilter";
import { DateRangePicker, expandMonthsFromDates, formatPeriodLabel, applyPeriodToSearchParams, effectiveDateRange } from "../components/DateRangePicker";
import { fmtAmountNum, fmtAmountRs, amountUnitSub } from "../utils/amountFormat";

const EMI_COLOR     = "#3B5B7A";
const LUMP_COLOR    = "#5FA8A0";
const BAR_COLOR     = "#3B5B7A";

// --- KPI Card ----------------------------------------------------------------
function KpiCard({ label, sub, value, accent = false, onClick }) {
  const clickable = typeof onClick === "function";
  return (
    <div
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={onClick}
      onKeyDown={clickable ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } } : undefined}
      title={clickable ? "View details" : undefined}
      className={`flex flex-col items-center justify-center rounded-xl border px-4 py-3 min-w-[120px] text-center ${
        accent
          ? "bg-gray-100 border-blue-300"
          : "bg-white border-gray-200"
      } ${clickable ? "cursor-pointer hover:border-blue-400 hover:shadow-sm transition-colors" : ""}`}
    >
      <p className="text-gray-500 text-xs leading-tight mb-1">{label}</p>
      {sub && <p className="text-gray-400 text-[10px] mb-1">{sub}</p>}
      <p className="text-gray-900 font-bold text-lg leading-tight">{value}</p>
    </div>
  );
}

function fmtKpiCell(val, fmt) {
  if (val == null || val === "") return " - ";
  if (fmt === "lakhs") return fmtAmountRs(val);
  const n = Number(val);
  return Number.isFinite(n) ? n.toLocaleString("en-IN") : String(val);
}

function KpiDetailModal({ title, subtitle, note, dimensionLabel, loading, error, columns, rows, totals, onClose }) {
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
        onClick={(e) => e.stopPropagation()}
      >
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
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">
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
                    <th className="py-2 pr-4 font-semibold">{dimensionLabel || "Centre"}</th>
                    {(columns || []).map((col) => (
                      <th key={col.key} className="py-2 pl-4 text-right font-semibold">{col.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <tr key={`${row.centre || i}`} className="border-b border-gray-100 hover:bg-gray-50">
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
        </div>
      </div>
    </div>
  );
}

// --- Multi-select filter -----------------------------------------------------
function MultiSelect({ label, options, selected, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const toggle = (val) => {
    const next = selected.includes(val)
      ? selected.filter((v) => v !== val)
      : [...selected, val];
    onChange(next);
    setOpen(false);
    setQuery("");
  };

  const allSelected = selected.length === 0;
  const displayLabel = allSelected
    ? "All"
    : selected.length === 1
    ? (options.find((o) => String(o.value) === String(selected[0]))?.label || selected[0])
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
      <button
        onClick={() => { setOpen((v) => !v); setQuery(""); }}
        className="flex items-center gap-2 bg-gray-100 border border-gray-300 hover:border-blue-500 rounded-lg px-3 py-2 text-sm text-gray-700 min-w-[160px] transition-colors"
      >
        <span className="flex-1 text-left truncate">{displayLabel}</span>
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
          {filtered.map((opt) => {
            const val = String(opt.value);
            const checked = selected.includes(val);
            return (
              <label key={val} className="flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-gray-100 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(val)}
                  className="accent-blue-500 w-3.5 h-3.5"
                />
                <span className="truncate">{opt.label}</span>
              </label>
            );
          })}
          {filtered.length === 0 && (
            <p className="px-3 py-2 text-sm text-gray-400">No centres found</p>
          )}
        </div>
      )}
    </div>
  );
}

// --- Custom donut label ------------------------------------------------------
const RADIAN = Math.PI / 180;
function DonutLabel({ cx, cy, midAngle, innerRadius, outerRadius, name, pct }) {
  if (pct < 5) return null;
  const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);
  return (
    <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight="bold">
      {`${pct}%`}
    </text>
  );
}

// --- Collapsible Section ----------------------------------------------------
function CollapsibleSection({ title, icon, children }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-gray-100/50 transition-colors"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className={`w-4 h-4 text-gray-500 transition-transform flex-shrink-0 ${open ? "rotate-90" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
        </svg>
        <span className="text-base">{icon}</span>
        <span className="text-gray-700 font-semibold text-sm">{title}</span>
      </button>
      {open && <div className="border-t border-gray-200">{children}</div>}
    </div>
  );
}

// --- Main component ----------------------------------------------------------
export default function CollectionDashboard({ active = true }) {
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
  const [kpiMetric, setKpiMetric]     = useState(null);
  const [kpiDetail, setKpiDetail]     = useState(null);
  const [kpiLoading, setKpiLoading]   = useState(false);
  const [kpiError, setKpiError]       = useState(null);

  const { from: periodFrom, to: periodTo } = effectiveDateRange(appliedFrom, appliedTo);
  const selMonths = expandMonthsFromDates(filters.months, periodFrom, periodTo);
  useSyncAnalyticsFilters(
    effectiveCentreIds(filters.branches, selBranches, centreType),
    selMonths,
  );

  const fetchData = useCallback(() => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    const branchIds = effectiveCentreIds(filters.branches, selBranches, centreType);
    if (branchIds.length) params.set("branches", branchIds.join(","));
    applyPeriodToSearchParams(params, filters.months, appliedFrom, appliedTo);
    if (selBatches.length) params.set("batches", selBatches.join(","));
    axios.get(`${API}/analytics/collection/data?${params}`)
      .then(({ data }) => { setData(data); setLoading(false); })
      .catch((err) => { setError(err.response?.data?.detail || "Failed to load data"); setLoading(false); });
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
    axios.get(`${API}/analytics/collection/kpi-detail?${params}`)
      .then(({ data: detail }) => { setKpiDetail(detail); setKpiLoading(false); })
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

  const periodLabel = formatPeriodLabel(fromDate, toDate);

  const branchLabel = centreTypeLabel(centreType, selBranches.length);

  const kpis = data?.kpis || {};
  const monthly = data?.monthly || [];
  const feeStructure = data?.fee_structure || [];

  const typedBranches = filterBranchesByType(filters.branches, centreType);
  const branchOptions = toBranchOptions(typedBranches);

  return (
    <div className="h-full flex flex-col bg-gray-50 overflow-auto" data-dashboard-export>
      {/* Header */}
      <div className="flex-shrink-0 bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-gray-900 font-bold text-lg">Collection Dashboard</h2>
          <p className="text-gray-500 text-xs mt-0.5">
            Period: <span className="text-gray-700">{periodLabel}</span>
            &nbsp;-&nbsp;
            <span className="text-gray-700">{branchLabel}</span>
          </p>
        </div>
        <div className="flex items-end gap-4 flex-wrap">
          <CentreTypeSelect value={centreType} onChange={onCentreTypeChange} />
          <MultiSelect
            label="Centre"
            options={branchOptions}
            selected={selBranches}
            onChange={setSelBranches}
          />
          <BatchSelect options={batchOptions} selected={selBatches} onChange={setSelBatches} disabled={!hasCentres} />
          <DateRangePicker
            months={filters.months}
            fromVal={fromDate}
            toVal={toDate}
            onFromChange={setFromDate}
            onToChange={setToDate}
          />
          <button
            onClick={applyFilters}
            className="mb-0 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-gray-900 text-sm rounded-lg font-medium transition-colors"
          >
            Apply
          </button>
          <ExportButton
            fileStem="collection-dashboard"
            disabled={loading || !!error}
            sections={[
              { title: "KPIs", rows: kpisToRows(kpis) },
              { title: "Monthly", rows: monthly },
              { title: "Fee structure", rows: feeStructure },
              { title: "Monthly details", rows: data?.monthly_details || [] },
              { title: "Centre data", rows: data?.centre_data || [] },
            ]}
          />
        </div>
      </div>

      {/* Body */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center gap-3 text-gray-500">
            <span className="w-8 h-8 border-2 border-gray-300 border-t-blue-400 rounded-full animate-spin" />
            Loading collection data...
          </div>
        </div>
      ) : error ? (
        <div className="flex-1 flex items-center justify-center text-red-500 text-sm">{error}</div>
      ) : (
        <div className="flex-1 overflow-auto p-6 space-y-6">

          {/* -- KPI Cards -- */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
            <KpiCard accent label="Total Collection" sub={amountUnitSub(kpis.total_collection, { parens: true })} value={fmtAmountNum(kpis.total_collection)} onClick={() => setKpiMetric("total_collection")} />
            <KpiCard label="New Student" sub="(Count)" value={kpis.new_student_count?.toLocaleString() ?? " - "} onClick={() => setKpiMetric("new_student_count")} />
            <KpiCard label="New Student Collection" sub={amountUnitSub(kpis.new_student_collection, { parens: true })} value={fmtAmountNum(kpis.new_student_collection)} onClick={() => setKpiMetric("new_student_collection")} />
            <KpiCard label="Previous Student" sub="(Count)" value={kpis.prev_student_count?.toLocaleString() ?? " - "} onClick={() => setKpiMetric("prev_student_count")} />
            <KpiCard label="Previous Student Collection" sub={amountUnitSub(kpis.prev_student_collection, { parens: true })} value={fmtAmountNum(kpis.prev_student_collection)} onClick={() => setKpiMetric("prev_student_collection")} />
            <KpiCard label="Registered Student" sub="(Count)" value={kpis.registered_student_count?.toLocaleString() ?? " - "} onClick={() => setKpiMetric("registered_student_count")} />
            <KpiCard label="Registered Student Collection" sub={amountUnitSub(kpis.registered_student_collection, { parens: true })} value={fmtAmountNum(kpis.registered_student_collection)} onClick={() => setKpiMetric("registered_student_collection")} />
          </div>

          {/* -- Charts -- */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">

            {/* Monthly Collection Bar Chart */}
            <div className="lg:col-span-3 bg-white border border-gray-200 rounded-xl p-4">
              <p className="text-gray-600 text-sm font-semibold mb-1">Monthly Collection</p>
              <p className="text-gray-400 text-xs mb-4">[Amount in Lakhs]</p>
              {monthly.length === 0 ? (
                <div className="h-48 flex items-center justify-center text-gray-400 text-sm">No data</div>
              ) : (
                <div className="overflow-x-auto">
                  <div style={{ minWidth: Math.max(480, monthly.length * 64) }}>
                    <ResponsiveContainer width="100%" height={260}>
                      <BarChart data={monthly} margin={{ top: 20, right: 16, left: 0, bottom: 5 }}>
                        <XAxis dataKey="month_label" tick={{ fill: "#6b7280", fontSize: 12 }} />
                        <YAxis tick={{ fill: "#6b7280", fontSize: 11 }} tickFormatter={(v) => v.toFixed(0)} />
                        <Tooltip
                          contentStyle={{ background: "#ffffff", border: "1px solid #e5e7eb", borderRadius: 8 }}
                          labelStyle={{ color: "#111827" }}
                          formatter={(v) => [`${v} L`, "Collection"]}
                        />
                        <Bar dataKey="amount_lakhs" radius={[4, 4, 0, 0]} label={{ position: "top", fill: "#6b7280", fontSize: 10, formatter: (v) => v.toFixed(2) }}>
                          {monthly.map((_, i) => <Cell key={i} fill={BAR_COLOR} />)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>

            {/* Fee Structure Donut */}
            <div className="lg:col-span-2 bg-white border border-gray-200 rounded-xl p-4">
              <p className="text-gray-600 text-sm font-semibold mb-4">Fee Structure Collections</p>
              {feeStructure.length === 0 ? (
                <div className="h-48 flex items-center justify-center text-gray-400 text-sm">No data</div>
              ) : (
                <ResponsiveContainer width="100%" height={260}>
                  <PieChart>
                    <Pie
                      data={feeStructure}
                      cx="50%"
                      cy="45%"
                      innerRadius={70}
                      outerRadius={110}
                      dataKey="value"
                      labelLine={true}
                      label={({ name, pct, cx, cy, midAngle, innerRadius, outerRadius }) => (
                        <DonutLabel cx={cx} cy={cy} midAngle={midAngle} innerRadius={innerRadius} outerRadius={outerRadius} name={name} pct={pct} />
                      )}
                    >
                      {feeStructure.map((entry, i) => (
                        <Cell key={i} fill={entry.name === "Lumpsum" ? LUMP_COLOR : EMI_COLOR} />
                      ))}
                    </Pie>
                    <Legend
                      formatter={(value, entry) => (
                        <span style={{ color: "#374151", fontSize: 12 }}>
                          {value} &nbsp;
                          <span style={{ color: "#6b7280" }}>{entry.payload.pct}%</span>
                        </span>
                      )}
                    />
                    <Tooltip
                      contentStyle={{ background: "#ffffff", border: "1px solid #e5e7eb", borderRadius: 8 }}
                      formatter={(v, name) => [`${v} L`, name]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* -- Monthly Collection Details Table -- */}
          <CollapsibleSection title="Monthly Collection Details">
            {data?.monthly_details?.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-gray-100/60">
                      <th className="text-left px-4 py-2.5 text-gray-600 font-semibold border-b border-gray-300">Month</th>
                      <th className="text-right px-4 py-2.5 text-gray-600 font-semibold border-b border-gray-300">New Students</th>
                      <th className="text-right px-4 py-2.5 text-gray-600 font-semibold border-b border-gray-300">New Collection (L)</th>
                      <th className="text-right px-4 py-2.5 text-gray-600 font-semibold border-b border-gray-300">Prev Students</th>
                      <th className="text-right px-4 py-2.5 text-gray-600 font-semibold border-b border-gray-300">Prev Collection (L)</th>
                      <th className="text-right px-4 py-2.5 font-semibold border-b border-gray-300" style={{ color: "#3B5B7A" }}>Total (L)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.monthly_details.map((row, i) => (
                      <tr key={i} className={i % 2 === 0 ? "bg-white" : "bg-gray-50/50"}>
                        <td className="px-4 py-2.5 text-gray-700 font-medium border-b border-gray-200/50">{row.month_label}</td>
                        <td className="px-4 py-2.5 text-right text-gray-600 border-b border-gray-200/50">{row.new_count?.toLocaleString()}</td>
                        <td className="px-4 py-2.5 text-right border-b border-gray-200/50" style={{ color: "#3B5B7A" }}>{row.new_lakhs?.toFixed(2)}</td>
                        <td className="px-4 py-2.5 text-right text-gray-600 border-b border-gray-200/50">{row.prev_count?.toLocaleString()}</td>
                        <td className="px-4 py-2.5 text-right border-b border-gray-200/50" style={{ color: "#5FA8A0" }}>{row.prev_lakhs?.toFixed(2)}</td>
                        <td className="px-4 py-2.5 text-right font-semibold border-b border-gray-200/50" style={{ color: "#3B5B7A" }}>{row.total_lakhs?.toFixed(2)}</td>
                      </tr>
                    ))}
                    {/* Totals row */}
                    <tr className="bg-gray-100 font-semibold">
                      <td className="px-4 py-2.5 text-gray-900">Total</td>
                      <td className="px-4 py-2.5 text-right text-gray-700">
                        {data.monthly_details.reduce((s,r) => s + (r.new_count||0), 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right" style={{ color: "#3B5B7A" }}>
                        {data.monthly_details.reduce((s,r) => s + (r.new_lakhs||0), 0).toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-gray-700">
                        {data.monthly_details.reduce((s,r) => s + (r.prev_count||0), 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right" style={{ color: "#5FA8A0" }}>
                        {data.monthly_details.reduce((s,r) => s + (r.prev_lakhs||0), 0).toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 text-right" style={{ color: "#3B5B7A" }}>
                        {data.monthly_details.reduce((s,r) => s + (r.total_lakhs||0), 0).toFixed(2)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-gray-400 text-sm p-4">No data</p>
            )}
          </CollapsibleSection>

          {/* -- Centre-wise Collection (Horizontal Bar Chart) -- */}
          <CollapsibleSection title="Centre-wise Collection">
            {data?.centre_data?.length ? (
              <div className="p-4">
                <p className="text-gray-400 text-xs mb-4">[Amount in Lakhs  -  All Centres, sorted by collection]</p>
                <ResponsiveContainer width="100%" height={Math.max(320, data.centre_data.length * 28)}>
                  <BarChart
                    layout="vertical"
                    data={data.centre_data}
                    margin={{ top: 4, right: 60, left: 10, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fill: "#6b7280", fontSize: 11 }}
                      tickFormatter={(v) => v.toFixed(0)}
                      label={{ value: "Collection (Lakhs)", position: "insideBottom", offset: -10, fill: "#6b7280", fontSize: 12 }}
                    />
                    <YAxis
                      type="category"
                      dataKey="centre"
                      width={140}
                      tick={{ fill: "#374151", fontSize: 11 }}
                    />
                    <Tooltip
                      contentStyle={{ background: "#ffffff", border: "1px solid #e5e7eb", borderRadius: 8 }}
                      formatter={(v, _name, props) => [
                        `Collection (Lakhs)=${v}`,
                        `Centre=${props.payload.centre}`,
                      ]}
                      labelFormatter={() => ""}
                    />
                    <Bar dataKey="total_lakhs" radius={[0, 3, 3, 0]}>
                      {data.centre_data.map((_, i) => (
                        <Cell key={i} fill={greenGradient(i, data.centre_data.length)} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-gray-400 text-sm p-4">No data</p>
            )}
          </CollapsibleSection>

          <p className="text-gray-400 text-xs italic">* Above figures are coming from ERP Collection Report</p>
        </div>
      )}

      {kpiMetric && (
        <KpiDetailModal
          title={kpiDetail?.title || "KPI details"}
          subtitle={`${periodLabel}  -  ${branchLabel}`}
          note={kpiDetail?.note}
          dimensionLabel={kpiDetail?.dimension_label || "Centre"}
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
