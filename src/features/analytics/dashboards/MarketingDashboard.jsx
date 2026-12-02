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
import { useSyncAnalyticsFilters } from "../hooks/useSyncAnalyticsFilters";
import { useDashboardFilters } from "../context/AnalyticsFilterContext";

// --- Shared filter components -------------------------------------------------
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

// --- KPI Card -----------------------------------------------------------------
function KpiCard({ label, value, sub, accent = false, green = false, red = false, onClick }) {
  const border = accent ? "border-blue-300" : green ? "border-green-300" : red ? "border-red-300" : "border-gray-200";
  const bg     = accent ? "bg-gray-100" : green ? "bg-green-50" : red ? "bg-red-50" : "bg-white";
  const valCls = green ? "text-[#5FA8A0]" : red ? "text-[#C96B5C]" : "text-gray-900";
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

// --- Section card -------------------------------------------------------------
function Section({ title, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden h-full flex flex-col">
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

const STATUS_COLORS = ["#3B5B7A","#5FA8A0","#8A6F8E","#C96B5C","#6B8499","#8BC4BD","#A992AB","#D49A90"];

// --- Donut label -------------------------------------------------------------
const RAD = Math.PI / 180;
function DonutLabel({ cx, cy, midAngle, innerRadius, outerRadius, pct }) {
  if (pct < 5) return null;
  const r = innerRadius + (outerRadius - innerRadius) * 0.5;
  return (
    <text x={cx + r * Math.cos(-midAngle * RAD)} y={cy + r * Math.sin(-midAngle * RAD)}
      fill="white" textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight="bold">
      {pct}%
    </text>
  );
}

export default function MarketingDashboard({ active = true }) {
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
    axios.get(`${API}/analytics/marketing/data`, {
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
    axios.get(`${API}/analytics/marketing/kpi-detail`, {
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

  const fmt = n => (n ?? 0).toLocaleString("en-IN");

  const typedBranches = filterBranchesByType(filters.branches, centreType);
  const branchOptions = toBranchOptions(typedBranches);

  const periodLabel = formatPeriodLabel(fromDate, toDate);
  const branchLabel = centreTypeLabel(centreType, selBranch.length);

  const kpis         = data?.kpis         || {};
  const monthlyLeads = data?.monthly_leads || [];
  const statusPie    = data?.status_pie    || [];
  const branchLeads  = data?.branch_leads  || [];
  const campaigns    = data?.campaigns     || [];

  const chartH = Math.max(320, branchLeads.length * 32);

  return (
    <div className="h-full flex flex-col bg-gray-50" data-dashboard-export onClick={e => e.stopPropagation()}>

      {/* -- Header ---------------------------------------------------------- */}
      <div className="flex-shrink-0 bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-gray-900 font-bold text-lg">Marketing Dashboard</h2>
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
            fileStem="marketing-dashboard"
            disabled={loading || !!error}
            sections={[
              { title: "KPIs", rows: kpisToRows(kpis) },
              { title: "Monthly leads", rows: monthlyLeads },
              { title: "Status mix", rows: statusPie },
              { title: "Centre leads", rows: branchLeads },
              { title: "Campaigns", rows: campaigns },
            ]}
          />
        </div>
      </div>

      {/* -- Content ---------------------------------------------------------- */}
      <div className="flex-1 overflow-auto p-5 space-y-5">
        {error && <div className="bg-red-900/30 border border-red-700 text-red-300 rounded-xl px-4 py-3 text-sm">{error}</div>}

        {loading ? (
          <div className="flex-1 flex items-center justify-center h-64">
            <div className="flex flex-col items-center gap-3 text-gray-500">
              <span className="w-8 h-8 border-2 border-gray-300 border-t-blue-400 rounded-full animate-spin" />
              Loading marketing data...
            </div>
          </div>
        ) : (
          <>
            {/* -- KPI Row 1: Students (LMS) ------------------------------- */}
            <div>
              <p className="text-gray-400 text-[10px] uppercase tracking-widest mb-2 px-1">Students (LMS)</p>
              <div className="grid grid-cols-3 gap-3">
                <KpiCard label="Total Students"    value={fmt(kpis.total_students)}  accent onClick={() => setKpiMetric("total_students")} />
                <KpiCard label="New Students"      value={fmt(kpis.new_students)}    green onClick={() => setKpiMetric("new_students")} />
                <KpiCard label="Previous Students" value={fmt(kpis.prev_students)} onClick={() => setKpiMetric("prev_students")} />
              </div>
            </div>

            {/* -- KPI Row 2: Leads (CRM) --------------------------------- */}
            <div>
              <p className="text-gray-400 text-[10px] uppercase tracking-widest mb-2 px-1">Leads & Conversion (CRM)</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
                <KpiCard label="Total Leads"      value={fmt(kpis.total_leads)}   accent onClick={() => setKpiMetric("total_leads")} />
                <KpiCard label="Enrolled"         value={fmt(kpis.enrolled)}      green onClick={() => setKpiMetric("enrolled")} />
                <KpiCard label="Registered"       value={fmt(kpis.registered)} onClick={() => setKpiMetric("registered")} />
                <KpiCard label="Cancelled"        value={fmt(kpis.cancelled)}     red onClick={() => setKpiMetric("cancelled")} />
                <KpiCard label="Conversion Rate"  value={`${kpis.conversion_rate ?? 0}%`} green onClick={() => setKpiMetric("conversion_rate")} />
              </div>
            </div>

            {/* -- Row 1: Monthly Lead Trend (2/3) + Lead Status Donut (1/3) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2">
                <Section title="Monthly Lead Trend  -  Leads vs Enrolled">
                  {monthlyLeads.length === 0 ? <p className="text-gray-400 text-sm">No data</p> : (
                    <ResponsiveContainer width="100%" height={280}>
                      <ComposedChart data={monthlyLeads} margin={{ top: 8, right: 20, left: 0, bottom: 4 }}>
                        <XAxis dataKey="lbl" tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis yAxisId="left" tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis yAxisId="right" orientation="right" tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} unit="%" />
                        <Tooltip {...TT} formatter={(v, name) => [
                          name === "conv_pct" ? `${v}%` : v,
                          name === "total_leads" ? "Total Leads" : name === "enrolled" ? "Enrolled" : "Conv %"
                        ]} />
                        <Legend formatter={v => <span style={{ color: "#374151", fontSize: 12 }}>
                          {v === "total_leads" ? "Total Leads" : v === "enrolled" ? "Enrolled" : "Conv %"}
                        </span>} />
                        <Bar yAxisId="left" dataKey="total_leads" name="total_leads" fill="#3B5B7A" radius={[3,3,0,0]} opacity={0.85} />
                        <Bar yAxisId="left" dataKey="enrolled"    name="enrolled"    fill="#5FA8A0" radius={[3,3,0,0]} opacity={0.85} />
                        <Line yAxisId="right" type="monotone" dataKey="conv_pct" name="conv_pct"
                          stroke="#8A6F8E" strokeWidth={2} dot={{ r: 3, fill: "#8A6F8E" }} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  )}
                </Section>
              </div>

              <div className="lg:col-span-1">
                <Section title="Lead Status Distribution">
                  {statusPie.length === 0 ? <p className="text-gray-400 text-sm">No data</p> : (
                    <ResponsiveContainer width="100%" height={280}>
                      <PieChart>
                        <Pie data={statusPie} cx="50%" cy="46%" innerRadius={55} outerRadius={88}
                          paddingAngle={2} dataKey="value" nameKey="name"
                          labelLine={false} label={<DonutLabel />}>
                          {statusPie.map((_, i) => <Cell key={i} fill={STATUS_COLORS[i % STATUS_COLORS.length]} />)}
                        </Pie>
                        <Legend wrapperStyle={{ fontSize: 11 }}
                          formatter={v => <span style={{ color: "#374151" }}>{v}</span>} />
                        <Tooltip {...TT} formatter={(v, name) => [v.toLocaleString("en-IN"), name]} />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </Section>
              </div>
            </div>

            {/* -- Row 2: Branch Leads (2/3) + Campaign Table (1/3) -------- */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2">
                <Section title="Top Branches by Leads">
                  {branchLeads.length === 0 ? <p className="text-gray-400 text-sm">No data</p> : (
                    <ResponsiveContainer width="100%" height={chartH}>
                      <BarChart data={branchLeads} layout="vertical"
                        margin={{ top: 4, right: 60, left: 8, bottom: 4 }}>
                        <XAxis type="number" tick={{ fill: "#6b7280", fontSize: 10 }} axisLine={false} tickLine={false} />
                        <YAxis type="category" dataKey="branch" width={130}
                          tick={{ fill: "#374151", fontSize: 10 }} axisLine={false} tickLine={false} />
                        <Tooltip {...TT} formatter={(v, name) => [v, name === "leads" ? "Leads" : "Enrolled"]} />
                        <Legend formatter={v => <span style={{ color: "#374151", fontSize: 11 }}>
                          {v === "leads" ? "Leads" : "Enrolled"}
                        </span>} />
                        <Bar dataKey="leads"    name="leads"    fill="#3B5B7A" radius={[0,3,3,0]} />
                        <Bar dataKey="enrolled" name="enrolled" fill="#5FA8A0" radius={[0,3,3,0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </Section>
              </div>

              <div className="lg:col-span-1">
                <Section title="Campaign Performance">
                  {campaigns.length === 0 ? (
                    <p className="text-gray-400 text-sm">No campaign data for selected period.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-gray-600 border-collapse">
                        <thead>
                          <tr className="text-gray-500 text-[10px] uppercase border-b border-gray-200">
                            <th className="text-left py-2 pr-3">Campaign</th>
                            <th className="text-right py-2 pr-3">Leads</th>
                            <th className="text-right py-2">Enrolled</th>
                          </tr>
                        </thead>
                        <tbody>
                          {campaigns.map((c, i) => (
                            <tr key={i} className="border-b border-gray-200/40 hover:bg-gray-100/30 transition-colors">
                              <td className="py-1.5 pr-3 text-gray-900 truncate max-w-[120px]" title={c.campaign}>{c.campaign}</td>
                              <td className="py-1.5 pr-3 text-right">{c.leads}</td>
                              <td className="py-1.5 text-right" style={{ color: "#5FA8A0" }}>{c.enrolled}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Section>
              </div>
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
