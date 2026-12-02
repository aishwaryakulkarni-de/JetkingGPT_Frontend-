import { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, Cell } from "recharts";
import { API_BASE } from "../../../config";
import { useSyncAnalyticsFilters } from "../hooks/useSyncAnalyticsFilters";
import { useDashboardFilters } from "../context/AnalyticsFilterContext";
import { branchDropdownLabel } from "../utils/branches";
import { filterBranchesByType, effectiveCentreIds } from "../utils/centreTypes";
import { CentreTypeSelect } from "../components/CentreTypeSelect";
import { BatchSelect } from "../components/BatchSelect";
import { ExportButton } from "../components/ExportButton";
import { useBatchFilter } from "../hooks/useBatchFilter";
import { DateRangePicker, expandMonthsFromDates, effectiveDateRange } from "../components/DateRangePicker";
import { fmtAmountRs } from "../utils/amountFormat";

// --- Filter helpers ----------------------------------------------------------

function MultiSelect({ options, selected, onChange, placeholder }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const toggle = (id) => {
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
    setOpen(false);
    setQuery("");
  };
  const displayLabel = selected.length === 0 ? placeholder : selected.length === options.length ? "All Centres" : `${selected.length} selected`;
  const q = query.trim().toLowerCase();
  const filtered = q
    ? options.filter((o) => branchDropdownLabel(o.name).toLowerCase().includes(q) || String(o.name).toLowerCase().includes(q))
    : options;
  const selectedItems = selected
    .map((id) => options.find((o) => o.id === id))
    .filter(Boolean);
  const remove = (id) => onChange(selected.filter((x) => x !== id));
  return (
    <div className="relative">
      <p className="text-gray-500 text-xs mb-1 font-semibold uppercase tracking-wider">Centre</p>
      <button
        onClick={() => { setOpen(!open); setQuery(""); }}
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
          {selectedItems.map((o) => (
            <span key={o.id} className="inline-flex items-center gap-1 max-w-full bg-blue-50 text-blue-800 border border-blue-200 rounded-full px-2 py-0.5 text-xs">
              <span className="truncate">{branchDropdownLabel(o.name)}</span>
              <button type="button" title={`Remove ${branchDropdownLabel(o.name)}`} onClick={() => remove(o.id)} className="text-blue-600 hover:text-blue-900 leading-none">×</button>
            </span>
          ))}
        </div>
      )}
      {open && (
        <div className="absolute top-full mt-1 left-0 z-50 bg-white border border-gray-300 rounded-lg shadow-xl w-64 max-h-60 overflow-y-auto">
          <div className="sticky top-0 bg-white border-b border-gray-200 p-2">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              placeholder="Search centre"
              className="w-full px-2 py-1.5 text-xs text-gray-700 border border-gray-300 rounded-md outline-none focus:border-blue-500"
            />
          </div>
          {filtered.map((o) => (
            <label key={o.id} className="flex items-center gap-2 px-3 py-2 text-xs text-gray-600 hover:bg-gray-100 cursor-pointer">
              <input type="checkbox" checked={selected.includes(o.id)} onChange={() => toggle(o.id)} className="accent-blue-500" />
              <span className="truncate">{branchDropdownLabel(o.name)}</span>
            </label>
          ))}
          {filtered.length === 0 && (
            <p className="px-3 py-2 text-xs text-gray-400">No centres found</p>
          )}
        </div>
      )}
    </div>
  );
}

// --- Metric row definitions --------------------------------------------------

const METRIC_GROUPS = [
  {
    title: "STUDENTS",
    color: "from-slate-50 to-slate-100",
    border: "border-slate-600",
    rows: [
      { key: "total_students",  label: "Total Students",    fmt: "count",  bold: true },
      { key: "new_students",    label: "New Students",      fmt: "count",  green: true },
      { key: "prev_students",   label: "Previous Students", fmt: "count" },
    ],
  },
  {
    title: "BAD DEBT & DROPOUTS",
    color: "from-red-50 to-red-100",
    border: "border-red-700",
    rows: [
      { key: "dropout_count",   label: "Dropout Count",        fmt: "count",  red: true },
      { key: "bad_debt_lakhs",  label: "Bad Debt",   fmt: "lakhs",  red: true },
      { key: "rec_count",       label: "Recovered Count",       fmt: "count",  green: true },
      { key: "rec_lakhs",       label: "Recovered",  fmt: "lakhs",  green: true },
    ],
  },
  {
    title: "CAPACITY & OCCUPANCY",
    color: "from-teal-50 to-teal-100",
    border: "border-teal-700",
    rows: [
      { key: "centre_capacity", label: "Centre Capacity (Seats)", fmt: "count" },
      { key: "active_batches",  label: "Active Batches",          fmt: "count" },
      { key: "enrolled_seats",  label: "Students in Batches",     fmt: "count" },
      { key: "occupancy_pct",   label: "Occupancy %",             fmt: "pct",   amber: true },
    ],
  },
  {
    title: "REVENUE",
    color: "from-slate-50 to-slate-100",
    border: "border-slate-700",
    rows: [
      { key: "revenue_lakhs",   label: "Total Revenue",    fmt: "lakhs", bold: true, green: true },
      { key: "reg_fees_lakhs",  label: "Registration Fees", fmt: "lakhs" },
      { key: "rev_per_student", label: "Revenue / Student (Rs)",      fmt: "rupees" },
      { key: "rollover_lakhs",  label: "Rollover Collectable",  fmt: "lakhs", amber: true },
      { key: "refunds_lakhs",   label: "Refunds",          fmt: "lakhs", red: true },
    ],
  },
  {
    title: "CRM LEADS",
    color: "from-purple-50 to-purple-100",
    border: "border-purple-700",
    rows: [
      { key: "total_leads",    label: "Total Leads",      fmt: "count" },
      { key: "enrolled_leads", label: "Enrolled Leads",   fmt: "count",  green: true },
      { key: "conv_rate_pct",  label: "Conversion Rate %", fmt: "pct",   green: true },
    ],
  },
];

function fmtVal(val, fmt) {
  if (val == null || val === "" || val === undefined) return " - ";
  const n = Number(val);
  if (isNaN(n)) return " - ";
  if (fmt === "count")  return n.toLocaleString("en-IN");
  if (fmt === "lakhs")  return fmtAmountRs(n);
  if (fmt === "pct")    return n.toFixed(1) + "%";
  if (fmt === "rupees") return "Rs " + n.toLocaleString("en-IN");
  return String(n);
}

const CHART_COLORS = ["#3B5B7A","#5FA8A0","#8A6F8E","#C96B5C","#6B8499","#8BC4BD","#A992AB","#D49A90"];

// --- Main Component ----------------------------------------------------------

export default function ComparisonDashboard({ active = true }) {
  const {
    filters, centreType, selBranches, setSelBranches,
    fromDate, setFromDate, toDate, setToDate,
    appliedFrom, setAppliedFrom, appliedTo, setAppliedTo,
    onCentreTypeChange,
  } = useDashboardFilters();
  const branches = filters.branches || [];
  const months = filters.months || [];
  const { selBatches, setSelBatches, batchOptions, hasCentres } = useBatchFilter(selBranches);
  const [data, setData]               = useState([]);
  const [period, setPeriod]           = useState([]);
  const [loading, setLoading]         = useState(false);
  const [err, setErr]                 = useState(null);
  const [activeChart, setActiveChart] = useState("revenue");

  const load = useCallback((branchIds, monthList, from = "", to = "", batchIds = []) => {
    setLoading(true); setErr(null);
    const params = {};
    if (branchIds.length) params.branches = branchIds.join(",");
    if (monthList.length) params.months = monthList.join(",");
    if (from) params.date_from = from;
    if (to) params.date_to = to;
    if (batchIds.length) params.batches = batchIds.join(",");
    // Use axios so the shared auth interceptor attaches the Bearer token.
    axios.get(`${API_BASE}/analytics/comparison/data`, { params })
      .then(({ data: d }) => { setData(d.data || []); setPeriod(d.period || []); })
      .catch((e) => setErr(e.response?.data?.detail || e.message || "Failed to load data"))
      .finally(() => setLoading(false));
  }, []);

  const fetchData = useCallback(() => {
    const { from, to } = effectiveDateRange(appliedFrom, appliedTo);
    const monthList = expandMonthsFromDates(months, from, to);
    const branchIds = effectiveCentreIds(branches, selBranches, centreType);
    load(branchIds, monthList, from, to, selBatches);
  }, [load, months, appliedFrom, appliedTo, branches, selBranches, centreType, selBatches]);

  useEffect(() => { if (active) fetchData(); }, [fetchData, active]);

  const appliedBranches = effectiveCentreIds(branches, selBranches, centreType);
  const { from: periodFrom, to: periodTo } = effectiveDateRange(appliedFrom, appliedTo);
  const appliedMonths = expandMonthsFromDates(months, periodFrom, periodTo);
  useSyncAnalyticsFilters(appliedBranches, appliedMonths);

  const handleApply = () => {
    if (fromDate === appliedFrom && toDate === appliedTo) fetchData();
    else {
      setAppliedFrom(fromDate);
      setAppliedTo(toDate);
    }
  };

  const typedBranches = filterBranchesByType(branches, centreType);

  const periodLabel = period.length
    ? `${period[0]} - ${period[period.length - 1]}`
    : "Last 12 months";

  // Best centre for each metric (used for highlighting)
  const best = {};
  METRIC_GROUPS.forEach((g) =>
    g.rows.forEach(({ key, red }) => {
      if (!data.length) return;
      const vals = data.map((d) => Number(d[key]) || 0);
      best[key] = red ? Math.min(...vals) : Math.max(...vals);
    })
  );

  // Chart datasets
  const chartMetrics = {
    revenue:   { key: "revenue_lakhs",  label: "Revenue",   color: "#3B5B7A" },
    students:  { key: "total_students", label: "Total Students",       color: "#5FA8A0" },
    occupancy: { key: "occupancy_pct",  label: "Occupancy %",          color: "#8A6F8E" },
    leads:     { key: "total_leads",    label: "Total Leads (CRM)",    color: "#C96B5C" },
  };

  const chartData = data.map((c, i) => ({
    name:  c.centre,
    value: Number(c[chartMetrics[activeChart].key]) || 0,
    fill:  CHART_COLORS[i % CHART_COLORS.length],
  }));

  return (
    <div className="h-full flex flex-col overflow-hidden bg-gray-50" data-dashboard-export>
      {/* Header */}
      <div className="flex-shrink-0 bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-lg font-bold text-gray-900">Centre Comparison Report</h1>
          <p className="text-xs text-gray-500 mt-0.5">{periodLabel} - {data.length} centres</p>
        </div>
        <div className="flex items-end gap-4 flex-wrap">
          <CentreTypeSelect value={centreType} onChange={onCentreTypeChange} />
          <MultiSelect
            options={typedBranches}
            selected={selBranches}
            onChange={setSelBranches}
            placeholder={centreType === "Owned" ? "Owned Centres" : centreType === "Franchisee" ? "Franchisee Centres" : "All Centres"}
          />
          <BatchSelect options={batchOptions} selected={selBatches} onChange={setSelBatches} disabled={!hasCentres} />
          <DateRangePicker
            months={months}
            fromVal={fromDate}
            toVal={toDate}
            onFromChange={setFromDate}
            onToChange={setToDate}
          />
          <button
            onClick={handleApply}
            disabled={loading}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-gray-900 text-sm font-medium disabled:opacity-50 transition-colors"
          >
            {loading ? "Loading..." : "Apply"}
          </button>
          <ExportButton
            fileStem="comparison-dashboard"
            disabled={loading || !!err}
            sections={[
              { title: "Centre comparison", rows: data },
            ]}
          />
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4">
        {err && <div className="text-red-500 text-sm p-4">{err}</div>}
        {!loading && !err && data.length === 0 && (
          <div className="flex items-center justify-center h-40 text-gray-400">No data available for the selected period.</div>
        )}

        {data.length > 0 && (
          <>
            {/* Summary KPI Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
              {[
                { label: "Top Revenue Centre",    val: data.reduce((a,b)=>(b.revenue_lakhs>a.revenue_lakhs?b:a),data[0])?.centre,                                                                                          sub: fmtAmountRs(data.reduce((a,b)=>(b.revenue_lakhs>a.revenue_lakhs?b:a),data[0])?.revenue_lakhs),          color:"text-[#3B5B7A]" },
                { label: "Top Student Centre",    val: data.reduce((a,b)=>(b.total_students>a.total_students?b:a),data[0])?.centre,                                                                                        sub: `${data.reduce((a,b)=>(b.total_students>a.total_students?b:a),data[0])?.total_students} students`,            color:"text-[#5FA8A0]" },
                { label: "Best Occupancy",        val: data.reduce((a,b)=>(b.occupancy_pct>a.occupancy_pct?b:a),data[0])?.centre,                                                                                          sub: `${data.reduce((a,b)=>(b.occupancy_pct>a.occupancy_pct?b:a),data[0])?.occupancy_pct?.toFixed(1)}%`,           color:"text-[#8A6F8E]" },
                { label: "Best Conversion (CRM)", val: data.filter(d=>d.total_leads>0).reduce((a,b)=>(b.conv_rate_pct>a.conv_rate_pct?b:a),data.filter(d=>d.total_leads>0)[0]||data[0])?.centre,                          sub: `${data.filter(d=>d.total_leads>0).reduce((a,b)=>(b.conv_rate_pct>a.conv_rate_pct?b:a),data.filter(d=>d.total_leads>0)[0]||data[0])?.conv_rate_pct?.toFixed(1)||" - "}%`, color:"text-[#C96B5C]" },
              ].map((s) => (
                <div key={s.label} className="bg-white rounded-xl border border-gray-200 px-4 py-3">
                  <p className="text-gray-400 text-xs mb-1">{s.label}</p>
                  <p className={`text-sm font-bold ${s.color} truncate`}>{s.val || " - "}</p>
                  <p className="text-gray-500 text-xs mt-0.5">{s.sub}</p>
                </div>
              ))}
            </div>

            {/* Bar chart switcher */}
            <div className="bg-white rounded-xl border border-gray-200 p-4 mb-4">
              <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                <h2 className="text-sm font-semibold text-gray-700">Centre Comparison  -  Visual</h2>
                <div className="flex gap-1">
                  {Object.entries(chartMetrics).map(([k, v]) => (
                    <button key={k} onClick={() => setActiveChart(k)}
                      className={`px-3 py-1 rounded text-xs font-medium transition-colors ${activeChart === k ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>
                      {v.label.split(" ")[0]}
                    </button>
                  ))}
                </div>
              </div>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={chartData} margin={{ top: 5, right: 10, bottom: 60, left: 10 }}>
                  <XAxis dataKey="name" tick={{ fill: "#6b7280", fontSize: 10 }} angle={-35} textAnchor="end" interval={0} />
                  <YAxis tick={{ fill: "#6b7280", fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{ background: "#ffffff", border: "1px solid #e5e7eb", borderRadius: 8, fontSize: 12 }}
                    formatter={(v) => [typeof v === "number" ? v.toLocaleString("en-IN") : v, chartMetrics[activeChart].label]}
                  />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                    {chartData.map((e, i) => <Cell key={i} fill={e.fill} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Comparison Table */}
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="p-4 border-b border-gray-200">
                <h2 className="text-sm font-semibold text-gray-700">Centre-wise Metrics Comparison</h2>
                <p className="text-xs text-gray-400 mt-0.5">Scroll right to see all centres - Highlighted cells show best value per row</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse min-w-max">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="sticky left-0 bg-gray-100 z-10 px-4 py-3 text-left text-gray-600 font-semibold min-w-[220px] border-r border-gray-300">Metric</th>
                      {data.map((c) => (
                        <th key={c.centre_id} className="px-4 py-3 text-center text-gray-700 font-bold min-w-[140px] border-r border-gray-300/50 whitespace-nowrap">
                          {c.centre}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {METRIC_GROUPS.map((group) => (
                      <>
                        {/* Section header */}
                        <tr key={group.title} className={`bg-gradient-to-r ${group.color}`}>
                          <td colSpan={data.length + 1} className={`px-4 py-2 text-xs font-bold tracking-wider border-l-4 ${group.border} text-gray-800`}>
                            {group.title}
                          </td>
                        </tr>
                        {/* Metric rows */}
                        {group.rows.map((row, ri) => {
                          const vals = data.map((c) => Number(c[row.key]) || 0);
                          const bestVal = best[row.key];
                          return (
                            <tr key={row.key} className={ri % 2 === 0 ? "bg-gray-50/60" : "bg-gray-50/30"}>
                              <td className="sticky left-0 bg-white z-10 px-4 py-2.5 border-r border-gray-200 font-medium text-gray-600 whitespace-nowrap">
                                {row.label}
                              </td>
                              {data.map((c, ci) => {
                                const val = Number(c[row.key]) || 0;
                                const isBest = val === bestVal && bestVal !== 0;
                                let cellColor = "text-gray-600";
                                if (row.red)   cellColor = "text-red-500";
                                if (row.green) cellColor = "text-[#5FA8A0]";
                                if (row.amber) cellColor = "text-[#8A6F8E]";
                                if (row.bold)  cellColor += " font-bold";
                                return (
                                  <td key={ci} className={`px-4 py-2.5 text-right border-r border-gray-200/50 ${cellColor} ${isBest ? "bg-blue-100 ring-1 ring-inset ring-blue-400" : ""}`}>
                                    {fmtVal(c[row.key], row.fmt)}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

          </>
        )}
      </div>
    </div>
  );
}
