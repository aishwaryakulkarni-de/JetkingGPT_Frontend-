import { useState, useEffect, useCallback } from "react";
import axios from "axios";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend,
  ComposedChart, Line,
} from "recharts";
import { API_BASE as API } from "../../../config";
import { toBranchOptions } from "../utils/branches";
import { filterBranchesByType, effectiveCentreIds, centreTypeLabel } from "../utils/centreTypes";
import { CentreTypeSelect } from "../components/CentreTypeSelect";
import { BatchSelect } from "../components/BatchSelect";
import { ExportButton, kpisToRows } from "../components/ExportButton";
import { useBatchFilter } from "../hooks/useBatchFilter";
import { DateRangePicker, expandMonthsFromDates, formatPeriodLabel, periodQueryParams, effectiveDateRange } from "../components/DateRangePicker";
import { fmtAmountRs, amountUnitSub } from "../utils/amountFormat";
import { useSyncAnalyticsFilters } from "../hooks/useSyncAnalyticsFilters";
import { useDashboardFilters } from "../context/AnalyticsFilterContext";

// --- Shared components --------------------------------------------------------
function MultiSelect({ label, options, selected, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const toggle = val => {
    onChange(selected.includes(val) ? selected.filter(v => v !== val) : [...selected, val]);
    setOpen(false);
    setQuery("");
  };
  const display = selected.length === 0 ? "All"
    : selected.length === 1 ? (options.find(o => String(o.value) === String(selected[0]))?.label || selected[0])
    : `${selected.length} selected`;
  const q = query.trim().toLowerCase();
  const filtered = q ? options.filter(o => String(o.label).toLowerCase().includes(q)) : options;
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
        <div className="absolute z-50 top-full mt-1 left-0 min-w-[220px] bg-white border border-gray-300 rounded-xl shadow-2xl max-h-64 overflow-y-auto">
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
          {filtered.map(o => (
            <label key={o.value} className="flex items-center gap-2 px-3 py-2 hover:bg-gray-100 cursor-pointer text-sm text-gray-700">
              <input type="checkbox" checked={selected.includes(String(o.value))} onChange={() => toggle(String(o.value))} className="accent-blue-500 w-3.5 h-3.5" />
              <span className="truncate">{o.label}</span>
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

function KpiCard({ label, sub, value, accent = false, red = false, green = false, amber = false, onClick }) {
  const bg     = accent ? "bg-gray-100" : red ? "bg-red-50" : green ? "bg-green-50" : amber ? "bg-amber-50" : "bg-white";
  const border = accent ? "border-blue-300" : red ? "border-red-300" : green ? "border-green-300" : amber ? "border-amber-300" : "border-gray-200";
  const valCls = red ? "text-[#C96B5C]" : green ? "text-[#5FA8A0]" : amber ? "text-[#8A6F8E]" : "text-gray-900";
  const clickable = typeof onClick === "function";
  return (
    <div
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={onClick}
      onKeyDown={clickable ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } } : undefined}
      title={clickable ? "View details" : undefined}
      className={`flex flex-col items-center justify-center rounded-xl border px-3 py-3 text-center min-w-0 ${bg} ${border} ${
        clickable ? "cursor-pointer hover:border-blue-400 hover:shadow-sm transition-colors" : ""
      }`}
    >
      <p className="text-xs leading-tight mb-0.5 text-gray-500">{label}</p>
      {sub && <p className="text-gray-400 text-[10px] mb-1">{sub}</p>}
      <p className={`font-bold text-lg leading-tight ${valCls}`}>{value}</p>
    </div>
  );
}

function fmtKpiCell(val, fmt) {
  if (val == null || val === "") return " - ";
  if (fmt === "lakhs") return fmtAmountRs(val);
  if (fmt === "rupees") {
    const n = Number(val);
    return Number.isFinite(n) ? `Rs ${n.toLocaleString("en-IN")}` : " - ";
  }
  if (fmt === "pct") {
    const n = Number(val);
    return Number.isFinite(n) ? `${n.toFixed(1)}%` : " - ";
  }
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

function Section({ title, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden flex flex-col">
      <button onClick={() => setOpen(v => !v)}
        className="flex-shrink-0 w-full flex items-center justify-between px-5 py-3.5 hover:bg-gray-100/40 transition-colors">
        <h2 className="text-xs font-semibold text-gray-600 uppercase tracking-wider">{title}</h2>
        <svg xmlns="http://www.w3.org/2000/svg" className={`w-4 h-4 text-gray-500 transition-transform ${open ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {open && <div className="px-5 pb-5 flex-1">{children}</div>}
    </div>
  );
}

const TT = {
  contentStyle: { backgroundColor: "#ffffff", border: "1px solid #e5e7eb", borderRadius: 8 },
  labelStyle:   { color: "#111827" },
};

const PIE_COLORS = ["#3B5B7A","#5FA8A0","#8A6F8E","#C96B5C","#6B8499","#8BC4BD","#A992AB","#D49A90"];

const RAD = Math.PI / 180;
function DonutLabel({ cx, cy, midAngle, innerRadius, outerRadius, percent }) {
  const pct = Math.round(percent * 100);
  if (pct < 5) return null;
  const r = innerRadius + (outerRadius - innerRadius) * 0.5;
  return (
    <text x={cx + r * Math.cos(-midAngle * RAD)} y={cy + r * Math.sin(-midAngle * RAD)}
      fill="white" textAnchor="middle" dominantBaseline="central" fontSize={10} fontWeight="bold">
      {pct}%
    </text>
  );
}

export default function BEPDashboard({ active = true }) {
  const {
    filters, centreType, selBranches: selBranch, setSelBranches: setSelBranch,
    fromDate, setFromDate, toDate, setToDate,
    appliedFrom, setAppliedFrom, appliedTo, setAppliedTo,
    onCentreTypeChange,
  } = useDashboardFilters();
  const [data, setData]           = useState(null);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState("");
  const { selBatches, setSelBatches, batchOptions, hasCentres } = useBatchFilter(selBranch);
  const [kpiMetric, setKpiMetric] = useState(null);
  const [kpiDetail, setKpiDetail] = useState(null);
  const [kpiLoading, setKpiLoading] = useState(false);
  const [kpiError, setKpiError] = useState(null);

  const fetchData = useCallback(() => {
    setLoading(true); setError("");
    const branchIds = effectiveCentreIds(filters.branches, selBranch, centreType);
    const { params: period } = periodQueryParams(filters.months, appliedFrom, appliedTo);
    axios.get(`${API}/analytics/bep/data`, {
      params: {
        branches: branchIds.join(","),
        ...period,
        ...(selBatches.length ? { batches: selBatches.join(",") } : {}),
      }
    }).then(r => { setData(r.data); setLoading(false); })
      .catch(e => { setError(e.response?.data?.detail || e.message); setLoading(false); });
  }, [selBranch, selBatches, centreType, appliedFrom, appliedTo, filters.months, filters.branches]);

  useEffect(() => { if (active) fetchData(); }, [fetchData, active]);

  useEffect(() => {
    if (!kpiMetric) {
      setKpiDetail(null);
      setKpiError(null);
      return;
    }
    setKpiLoading(true);
    setKpiError(null);
    const branchIds = effectiveCentreIds(filters.branches, selBranch, centreType);
    const { params: period } = periodQueryParams(filters.months, appliedFrom, appliedTo);
    axios.get(`${API}/analytics/bep/kpi-detail`, {
      params: {
        metric: kpiMetric,
        branches: branchIds.join(","),
        ...period,
        ...(selBatches.length ? { batches: selBatches.join(",") } : {}),
      },
    })
      .then(({ data: detail }) => { setKpiDetail(detail); setKpiLoading(false); })
      .catch((err) => {
        setKpiError(err.response?.data?.detail || "Failed to load details");
        setKpiLoading(false);
      });
  }, [kpiMetric, selBranch, selBatches, centreType, appliedFrom, appliedTo, filters.months, filters.branches]);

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
    effectiveCentreIds(filters.branches, selBranch, centreType),
    assistantMonths,
  );

  const fmtN = n => (n ?? 0).toLocaleString("en-IN");
  const fmtL = n => fmtAmountRs(n);
  const fmtR = n => n != null ? `Rs ${Number(n).toLocaleString("en-IN")}` : " - ";
  const fmtP = n => `${n ?? 0}%`;

  const typedBranches = filterBranchesByType(filters.branches, centreType);
  const branchOptions = toBranchOptions(typedBranches);

  const periodLabel = formatPeriodLabel(fromDate, toDate);
  const branchLabel = centreTypeLabel(centreType, selBranch.length);

  const kpis           = data?.kpis             || {};
  const incomeBreakdown= data?.income_breakdown  || [];
  const monthlyRevenue = data?.monthly_revenue   || [];
  const centreRevenue  = data?.centre_revenue    || [];
  const pendingRollover= data?.pending_rollover  || [];

  const centreH  = Math.max(320, centreRevenue.length * 32);
  const rolloverH= Math.max(320, pendingRollover.length * 32);

  // Total for income table
  const incomeTotal = incomeBreakdown.reduce((s, r) => s + (r.amount_lakhs || 0), 0);

  return (
    <div className="h-full flex flex-col bg-gray-50" data-dashboard-export onClick={e => e.stopPropagation()}>

      {/* -- Header ----------------------------------------------------------- */}
      <div className="flex-shrink-0 bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-gray-900 font-bold text-lg">BEP Dashboard</h2>
          <p className="text-gray-500 text-xs mt-0.5">
            Period: <span className="text-gray-700">{periodLabel}</span>
            &nbsp;-&nbsp;<span className="text-gray-700">{branchLabel}</span>
          </p>
        </div>
        <div className="flex items-end gap-4 flex-wrap">
          <CentreTypeSelect value={centreType} onChange={onCentreTypeChange} />
          <MultiSelect label="Centre" options={branchOptions} selected={selBranch} onChange={setSelBranch} />
          <BatchSelect options={batchOptions} selected={selBatches} onChange={setSelBatches} disabled={!hasCentres} />
          <DateRangePicker months={filters.months} fromVal={fromDate} toVal={toDate}
            onFromChange={setFromDate} onToChange={setToDate} />
          <button onClick={applyFilters}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-gray-900 text-sm rounded-lg font-medium transition-colors">
            Apply
          </button>
          <ExportButton
            fileStem="bep-dashboard"
            disabled={loading || !!error}
            sections={[
              { title: "KPIs", rows: kpisToRows(kpis) },
              { title: "Income breakdown", rows: incomeBreakdown },
              { title: "Monthly revenue", rows: monthlyRevenue },
              { title: "Centre revenue", rows: centreRevenue },
              { title: "Pending rollover", rows: pendingRollover },
            ]}
          />
        </div>
      </div>

      {/* -- Content ---------------------------------------------------------- */}
      <div className="flex-1 overflow-auto p-5 space-y-5">
        {error && <div className="bg-red-900/30 border border-red-700 text-red-300 rounded-xl px-4 py-3 text-sm">{error}</div>}

        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="flex flex-col items-center gap-3 text-gray-500">
              <span className="w-8 h-8 border-2 border-gray-300 border-t-blue-400 rounded-full animate-spin" />
              Loading BEP data...
            </div>
          </div>
        ) : (
          <>
            {/* -- KPI Row 1: Students & Capacity ---------------------------- */}
            <div>
              <p className="text-gray-400 text-[10px] uppercase tracking-widest mb-2 px-1">Students & Capacity</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                <KpiCard label="Total Students"      sub="(count)"  value={fmtN(kpis.total_students)}      accent onClick={() => setKpiMetric("total_students")} />
                <KpiCard label="New Students"        sub="(count)"  value={fmtN(kpis.new_students)}        green onClick={() => setKpiMetric("new_students")} />
                <KpiCard label="Previous Students"   sub="(count)"  value={fmtN(kpis.prev_students)} onClick={() => setKpiMetric("prev_students")} />
                <KpiCard label="Centre Capacity"     sub="(seats)"  value={fmtN(kpis.centre_capacity)} onClick={() => setKpiMetric("centre_capacity")} />
                <KpiCard label="Active Batches"      sub="(count)"  value={fmtN(kpis.active_batches)} onClick={() => setKpiMetric("active_batches")} />
                <KpiCard label="Enrolled in Batches" sub="(count)"  value={fmtN(kpis.enrolled_in_batches)} onClick={() => setKpiMetric("enrolled_in_batches")} />
                <KpiCard label="Capacity Utilisation"sub="%"        value={fmtP(kpis.capacity_util)}       amber onClick={() => setKpiMetric("capacity_util")} />
              </div>
            </div>

            {/* -- KPI Row 2: Revenue ---------------------------------------- */}
            <div>
              <p className="text-gray-400 text-[10px] uppercase tracking-widest mb-2 px-1">Revenue</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
                <KpiCard label="Total Revenue"         sub={amountUnitSub(kpis.total_revenue)} value={fmtL(kpis.total_revenue)}        green onClick={() => setKpiMetric("total_revenue")} />
                <KpiCard label="Registration Fees"     sub={amountUnitSub(kpis.reg_fees)} value={fmtL(kpis.reg_fees)} onClick={() => setKpiMetric("reg_fees")} />
                <KpiCard label="Net Revenue"           sub={amountUnitSub(kpis.net_revenue)} value={fmtL(kpis.net_revenue)}          accent onClick={() => setKpiMetric("net_revenue")} />
                <KpiCard label="Revenue per Student"   sub="in Rs"     value={fmtR(kpis.rev_per_student)} onClick={() => setKpiMetric("rev_per_student")} />
                <KpiCard label="Rollover Collectable"  sub={amountUnitSub(kpis.rollover_collectable)} value={fmtL(kpis.rollover_collectable)} amber onClick={() => setKpiMetric("rollover_collectable")} />
                <KpiCard label="Collection Efficiency" sub="%"        value={fmtP(kpis.collection_efficiency)}green onClick={() => setKpiMetric("collection_efficiency")} />
                <KpiCard label="Refunds"               sub={amountUnitSub(kpis.refunds)} value={fmtL(kpis.refunds)}              red onClick={() => setKpiMetric("refunds")} />
                <KpiCard label="Bad Debt (Dropouts)"   sub={amountUnitSub(kpis.bad_debt)} value={fmtL(kpis.bad_debt)}             red onClick={() => setKpiMetric("bad_debt")} />
              </div>
            </div>

            {/* -- Income breakdown table + donut ---------------------------- */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-1">
                <Section title="Income Breakdown (in Lakhs)">
                  {incomeBreakdown.length === 0 ? <p className="text-gray-400 text-sm">No data</p> : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-gray-600 border-collapse">
                        <thead>
                          <tr className="text-gray-500 text-xs uppercase border-b border-gray-200">
                            <th className="text-left py-2 pr-4">Income Type</th>
                            <th className="text-right py-2">in Lakhs</th>
                          </tr>
                        </thead>
                        <tbody>
                          {incomeBreakdown.map((r, i) => (
                            <tr key={i} className="border-b border-gray-200/40 hover:bg-gray-100/30 transition-colors">
                              <td className="py-2 pr-4 text-gray-900">{r.type}</td>
                              <td className="py-2 text-right font-mono">{r.amount_lakhs}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="border-t border-gray-300">
                            <td className="py-2 pr-4 font-bold text-gray-900">Total</td>
                            <td className="py-2 text-right font-bold font-mono" style={{ color: "#3B5B7A" }}>{incomeTotal.toFixed(2)}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </Section>
              </div>

              <div className="lg:col-span-2">
                <Section title="Income Distribution">
                  {incomeBreakdown.length === 0 ? <p className="text-gray-400 text-sm">No data</p> : (
                    <ResponsiveContainer width="100%" height={280}>
                      <PieChart>
                        <Pie data={incomeBreakdown} cx="50%" cy="47%"
                          innerRadius={65} outerRadius={100}
                          paddingAngle={2} dataKey="amount_lakhs" nameKey="type"
                          labelLine={false} label={<DonutLabel />}>
                          {incomeBreakdown.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                        </Pie>
                        <Legend wrapperStyle={{ fontSize: 11 }}
                          formatter={v => <span style={{ color: "#374151" }}>{v}</span>} />
                        <Tooltip {...TT} formatter={(v, name) => [`Rs ${v}L`, name]} />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </Section>
              </div>
            </div>

            {/* -- Monthly Revenue & Student Count --------------------------- */}
            <Section title="Monthly Revenue (in Lakhs) & Student Count">
              {monthlyRevenue.length === 0 ? <p className="text-gray-400 text-sm">No data</p> : (
                <ResponsiveContainer width="100%" height={280}>
                  <ComposedChart data={monthlyRevenue} margin={{ top: 8, right: 20, left: 0, bottom: 4 }}>
                    <XAxis dataKey="lbl" tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="left" tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip {...TT} formatter={(v, name) => [
                      name === "revenue_lakhs" ? `Rs ${v}L` : v.toLocaleString("en-IN"),
                      name === "revenue_lakhs" ? "Revenue" : "Students"
                    ]} />
                    <Legend formatter={v => <span style={{ color: "#374151", fontSize: 12 }}>
                      {v === "revenue_lakhs" ? "Revenue (L)" : "Students"}
                    </span>} />
                    <Bar    yAxisId="left"  dataKey="revenue_lakhs" name="revenue_lakhs" fill="#3B5B7A" radius={[4,4,0,0]} />
                    <Line  yAxisId="right" type="monotone" dataKey="students" name="students"
                      stroke="#5FA8A0" strokeWidth={2} dot={{ r: 3, fill: "#5FA8A0" }} />
                  </ComposedChart>
                </ResponsiveContainer>
              )}
            </Section>

            {/* -- Centre Revenue + Pending Rollover side by side ---------- */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <Section title="Top Centres  -  Revenue (in Lakhs)">
                {centreRevenue.length === 0 ? <p className="text-gray-400 text-sm">No data</p> : (
                  <ResponsiveContainer width="100%" height={centreH}>
                    <BarChart data={centreRevenue} layout="vertical"
                      margin={{ top: 4, right: 50, left: 8, bottom: 4 }}>
                      <XAxis type="number" tick={{ fill: "#6b7280", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis type="category" dataKey="centre" width={130}
                        tick={{ fill: "#374151", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip {...TT} formatter={(v, name) => [
                        name === "revenue_lakhs" ? `Rs ${v}L` : v.toLocaleString("en-IN"),
                        name === "revenue_lakhs" ? "Revenue" : "Students"
                      ]} />
                      <Legend formatter={v => <span style={{ color: "#374151", fontSize: 11 }}>
                        {v === "revenue_lakhs" ? "Revenue (L)" : "Students"}
                      </span>} />
                      <Bar dataKey="revenue_lakhs" name="revenue_lakhs" fill="#3B5B7A" radius={[0,3,3,0]} />
                      <Bar dataKey="students"      name="students"      fill="#5FA8A0" radius={[0,3,3,0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </Section>

              <Section title="Top Centres  -  Pending Rollover (in Lakhs)">
                {pendingRollover.length === 0 ? <p className="text-gray-400 text-sm">No data</p> : (
                  <ResponsiveContainer width="100%" height={rolloverH}>
                    <BarChart data={pendingRollover} layout="vertical"
                      margin={{ top: 4, right: 50, left: 8, bottom: 4 }}>
                      <XAxis type="number" tick={{ fill: "#6b7280", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis type="category" dataKey="centre" width={130}
                        tick={{ fill: "#374151", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip {...TT} formatter={(v, name) => [
                        name === "pending_lakhs" ? `Rs ${v}L` : v.toLocaleString("en-IN"),
                        name === "pending_lakhs" ? "Pending Dues" : "Students"
                      ]} />
                      <Legend formatter={v => <span style={{ color: "#374151", fontSize: 11 }}>
                        {v === "pending_lakhs" ? "Pending (L)" : "Students"}
                      </span>} />
                      <Bar dataKey="pending_lakhs" name="pending_lakhs" fill="#8A6F8E" radius={[0,3,3,0]} />
                      <Bar dataKey="students"      name="students"      fill="#5FA8A0" radius={[0,3,3,0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </Section>
            </div>
          </>
        )}
      </div>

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
