import { useState, useEffect, useCallback } from "react";
import axios from "axios";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend, LabelList,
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

// --- KPI Card -----------------------------------------------------------------
function KpiCard({ label, sub, value, accent = false, onClick }) {
  const clickable = typeof onClick === "function";
  return (
    <div
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={onClick}
      onKeyDown={clickable ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } } : undefined}
      title={clickable ? "View details" : undefined}
      className={`flex flex-col items-center justify-center rounded-xl border px-3 py-3 text-center min-w-0 ${
        accent ? "bg-gray-100 border-blue-300" : "bg-white border-gray-200"
      } ${clickable ? "cursor-pointer hover:border-blue-400 hover:shadow-sm transition-colors" : ""}`}
    >
      <p className="text-xs leading-tight mb-0.5 text-gray-500">{label}</p>
      {sub && <p className="text-gray-400 text-[10px] mb-1">{sub}</p>}
      <p className="font-bold text-lg leading-tight text-gray-900">{value}</p>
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

// --- Multi-select (matches Collection/Student style) --------------------------
function MultiSelect({ label, options, selected, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const toggle = (val) => {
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
            <label key={o.value} className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-gray-100 cursor-pointer text-sm text-gray-700">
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

// --- Collapsible Section card -------------------------------------------------
function Section({ title, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <button onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-gray-100/40 transition-colors">
        <h2 className="text-xs font-semibold text-gray-600 uppercase tracking-wider">{title}</h2>
        <svg xmlns="http://www.w3.org/2000/svg" className={`w-4 h-4 text-gray-500 transition-transform ${open ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {open && <div className="px-5 pb-5">{children}</div>}
    </div>
  );
}

// --- Tooltip styles shared ----------------------------------------------------
const TT = { contentStyle: { backgroundColor: "#ffffff", border: "1px solid #e5e7eb", borderRadius: 8 }, labelStyle: { color: "#111827" } };
const DONUT_COLORS = ["#3B5B7A", "#5FA8A0"];

function PctBarLabel({ x, y, width, height, value, fill }) {
  if (value == null || x == null || y == null) return null;
  return (
    <text
      x={x + width + 4}
      y={y + (height || 0) / 2}
      fill={fill || "#3B5B7A"}
      fontSize={11}
      fontWeight="700"
      dominantBaseline="middle"
    >
      {`${value}%`}
    </text>
  );
}

// --- Custom donut label -------------------------------------------------------
const RAD = Math.PI / 180;
function DonutLabel({ cx, cy, midAngle, innerRadius, outerRadius, pct }) {
  if (pct < 5) return null;
  const r = innerRadius + (outerRadius - innerRadius) * 0.5;
  return (
    <text x={cx + r * Math.cos(-midAngle * RAD)} y={cy + r * Math.sin(-midAngle * RAD)}
      fill="white" textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight="bold">
      {pct}%
    </text>
  );
}

function shareFromComparisonRows(rows) {
  const list = rows || [];
  const totRev = list.reduce((s, r) => s + Number(r.revenue_lakhs || 0), 0);
  const totStu = list.reduce((s, r) => s + Number(r.total_students || 0), 0);
  return list
    .map((r) => {
      const rev = Number(r.revenue_lakhs || 0);
      const stu = Number(r.total_students || 0);
      return {
        centre: r.centre,
        revenue_lakhs: rev,
        student_count: stu,
        rev_pct: totRev ? Math.round((rev / totRev) * 100) : 0,
        stu_pct: totStu ? Math.round((stu / totStu) * 100) : 0,
      };
    })
    .filter((r) => r.rev_pct > 0 || r.stu_pct > 0)
    .sort((a, b) => b.rev_pct - a.rev_pct);
}

export default function CourseRevenueDashboard({ active = true }) {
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
  const [selectedType, setSelectedType] = useState(null);
  const [kpiMetric, setKpiMetric] = useState(null);
  const [kpiDetail, setKpiDetail] = useState(null);
  const [kpiLoading, setKpiLoading] = useState(false);
  const [kpiError, setKpiError] = useState(null);

  const fetchData = useCallback(() => {
    setLoading(true); setError("");
    const branchIds = effectiveCentreIds(filters.branches, selBranch, centreType);
    const { params: period } = periodQueryParams(filters.months, appliedFrom, appliedTo);
    const params = {
      branches: branchIds.join(","),
      ...period,
      ...(selBatches.length ? { batches: selBatches.join(",") } : {}),
    };
    axios.get(`${API}/analytics/course-revenue/data`, { params })
      .then((r) => {
        const payload = r.data || {};
        if (payload.centre_share?.length) {
          setData(payload);
          setLoading(false);
          return null;
        }
        return axios.get(`${API}/analytics/comparison/data`, { params }).then((cmp) => {
          payload.centre_share = shareFromComparisonRows(cmp.data?.data || []);
          setData(payload);
          setLoading(false);
        });
      })
      .catch((e) => { setError(e.response?.data?.detail || e.message); setLoading(false); });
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
    axios.get(`${API}/analytics/course-revenue/kpi-detail`, {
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

  const fmt  = n => n?.toLocaleString("en-IN") ?? " - ";
  const fmtL = n => fmtAmountRs(n);
  const fmtR = n => n != null ? `Rs ${Number(n).toLocaleString("en-IN")}` : " - ";

  const kpis            = data?.kpis            || {};
  const courseTable     = data?.course_table     || [];
  const selectedTypeRow = courseTable.find((r) => r.course_type === selectedType) || null;
  const topCourses      = selectedTypeRow?.top_courses || [];
  const monthlyRevenue  = data?.monthly_revenue  || [];
  const monthlyRollover = data?.monthly_rollover || [];
  const contribution    = data?.contribution     || [];
  const centreShare     = data?.centre_share     || [];

  const typedBranches = filterBranchesByType(filters.branches, centreType);
  const branchOptions = toBranchOptions(typedBranches);

  const periodLabel = formatPeriodLabel(fromDate, toDate);
  const branchLabel = centreTypeLabel(centreType, selBranch.length);

  return (
    <div className="h-full flex flex-col bg-gray-50" data-dashboard-export onClick={e => e.stopPropagation()}>

      {/* -- Header (matches Student Dashboard style) ---------------------------- */}
      <div className="flex-shrink-0 bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-gray-900 font-bold text-lg">Course Revenue Dashboard</h2>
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
            fileStem="course-revenue-dashboard"
            disabled={loading || !!error}
            sections={[
              { title: "KPIs", rows: kpisToRows(kpis) },
              { title: "Course types", rows: courseTable },
              { title: "Monthly revenue", rows: monthlyRevenue },
              { title: "Monthly rollover", rows: monthlyRollover },
              { title: "Contribution", rows: contribution },
              { title: "Centre share", rows: centreShare },
            ]}
          />
        </div>
      </div>

      {/* -- Main scroll area --------------------------------------------------- */}
      <div className="flex-1 overflow-auto p-6 space-y-5">
        {error && (
          <div className="bg-red-900/30 border border-red-700 text-red-300 rounded-xl px-4 py-3 text-sm">{error}</div>
        )}

        {loading ? (
          <div className="flex items-center justify-center h-64 text-gray-500 text-sm">Loading...</div>
        ) : (
          <>
            {/* -- KPI Row 1 ---------------------------------------------------- */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <KpiCard label="Total Students" value={fmt(kpis.total_students)} onClick={() => setKpiMetric("total_students")} />
              <KpiCard label="Total Revenue" sub={amountUnitSub(kpis.total_revenue)} value={fmtL(kpis.total_revenue)} onClick={() => setKpiMetric("total_revenue")} />
              <KpiCard label="Revenue per Student" value={fmtR(kpis.rev_per_student)} onClick={() => setKpiMetric("rev_per_student")} />
              <KpiCard label="No. of Courses" value={fmt(kpis.num_courses)} onClick={() => setKpiMetric("num_courses")} />
              <KpiCard label="Revenue per Course" sub={amountUnitSub(kpis.rev_per_course)} value={fmtL(kpis.rev_per_course)} onClick={() => setKpiMetric("rev_per_course")} />
              <KpiCard label="Rollover Collectable" sub={amountUnitSub(kpis.rollover_collectable)} value={fmtL(kpis.rollover_collectable)} accent onClick={() => setKpiMetric("rollover_collectable")} />
            </div>

            {/* -- KPI Row 2 ---------------------------------------------------- */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <KpiCard label="New Students" value={fmt(kpis.new_students)} onClick={() => setKpiMetric("new_students")} />
              <KpiCard label="New Revenue" sub={amountUnitSub(kpis.new_revenue)} value={fmtL(kpis.new_revenue)} onClick={() => setKpiMetric("new_revenue")} />
              <KpiCard label="Rev/Student (New)" value={fmtR(kpis.rev_per_student_new)} onClick={() => setKpiMetric("rev_per_student_new")} />
              <KpiCard label="Previous Students" value={fmt(kpis.prev_students)} onClick={() => setKpiMetric("prev_students")} />
              <KpiCard label="Previous Revenue" sub={amountUnitSub(kpis.prev_revenue)} value={fmtL(kpis.prev_revenue)} onClick={() => setKpiMetric("prev_revenue")} />
              <KpiCard label="Rev/Student (Prev)" value={fmtR(kpis.rev_per_student_prev)} onClick={() => setKpiMetric("rev_per_student_prev")} />
            </div>

            {/* -- Course Type Breakdown Table ---------------------------------- */}
            <Section title="Course Type Breakdown">
              {courseTable.length === 0 ? (
                <p className="text-gray-400 text-sm">No data</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-gray-600 border-collapse">
                    <thead>
                      <tr className="text-gray-500 text-xs uppercase border-b border-gray-200">
                        {["Course Type","Revenue (L)","Courses","Rev/Course (L)","Students","Rev/Student","Dropout/BD","BD Value (L)","Recovered","Rec Value (L)"].map(h => (
                          <th key={h} className={`py-2 pr-4 ${h === "Course Type" ? "text-left" : "text-right"} whitespace-nowrap`}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {courseTable.map((r, i) => (
                        <tr key={i} className={`border-b border-gray-200/50 hover:bg-gray-100/30 transition-colors ${selectedType === r.course_type ? "bg-blue-50/70" : ""}`}>
                          <td className="py-2 pr-4 font-medium text-gray-900 whitespace-nowrap">
                            <button
                              type="button"
                              title="View top 5 courses"
                              onClick={() => setSelectedType((cur) => cur === r.course_type ? null : r.course_type)}
                              className="text-left text-blue-700 hover:text-blue-900 hover:underline"
                            >
                              {r.course_type}
                            </button>
                          </td>
                          <td className="py-2 pr-4 text-right">{r.revenue_lakhs}</td>
                          <td className="py-2 pr-4 text-right">{r.course_count}</td>
                          <td className="py-2 pr-4 text-right">{r.rev_per_course}</td>
                          <td className="py-2 pr-4 text-right">{r.student_count}</td>
                          <td className="py-2 pr-4 text-right">{fmt(r.rev_per_student)}</td>
                          <td className="py-2 pr-4 text-right" style={{ color: "#C96B5C" }}>{r.dropout_count}</td>
                          <td className="py-2 pr-4 text-right" style={{ color: "#C96B5C" }}>{r.dropout_lakhs}</td>
                          <td className="py-2 pr-4 text-right" style={{ color: "#8A6F8E" }}>{r.recovered_count}</td>
                          <td className="py-2 text-right" style={{ color: "#8A6F8E" }}>{r.recovered_lakhs}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {selectedType && (
                <div className="mt-4 pt-4 border-t border-gray-200">
                  <p className="text-sm font-semibold text-gray-800 mb-2">
                    Top 5 courses in {selectedType}
                  </p>
                  {topCourses.length === 0 ? (
                    <p className="text-gray-400 text-sm">No course revenue in the selected period.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-gray-600 border-collapse">
                        <thead>
                          <tr className="text-gray-500 text-xs uppercase border-b border-gray-200">
                            <th className="py-2 pr-4 text-left whitespace-nowrap">Course</th>
                            <th className="py-2 pr-4 text-right whitespace-nowrap">Revenue (L)</th>
                            <th className="py-2 pr-4 text-right whitespace-nowrap">Students</th>
                            <th className="py-2 text-right whitespace-nowrap">Rev/Student</th>
                          </tr>
                        </thead>
                        <tbody>
                          {topCourses.map((c, i) => (
                            <tr key={i} className="border-b border-gray-200/50">
                              <td className="py-2 pr-4 text-gray-900">{c.course || "—"}</td>
                              <td className="py-2 pr-4 text-right">{c.revenue_lakhs}</td>
                              <td className="py-2 pr-4 text-right">{c.student_count}</td>
                              <td className="py-2 text-right">{fmt(c.rev_per_student)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </Section>

            {/* -- Charts Row 1: Monthly Revenue (2/3) + Contribution donut (1/3) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2">
                <Section title="Monthly Revenue (in Lakhs)">
                  {monthlyRevenue.length === 0 ? (
                    <p className="text-gray-400 text-sm">No data</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={260}>
                      <BarChart data={monthlyRevenue} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                        <XAxis dataKey="lbl" tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} />
                        <Tooltip {...TT} itemStyle={{ color: "#3B5B7A" }} formatter={v => [`Rs ${v}L`, "Revenue"]} />
                        <Bar dataKey="revenue_lakhs" name="Revenue" fill="#3B5B7A" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </Section>
              </div>

              <div className="lg:col-span-1">
                <Section title="Student Revenue Contribution">
                  {contribution.every(c => c.value === 0) ? (
                    <p className="text-gray-400 text-sm">No data</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={260}>
                      <PieChart>
                        <Pie data={contribution} cx="50%" cy="48%" innerRadius={58} outerRadius={90}
                          paddingAngle={3} dataKey="value" nameKey="name"
                          labelLine={false} label={<DonutLabel />}>
                          {contribution.map((_, i) => <Cell key={i} fill={DONUT_COLORS[i % DONUT_COLORS.length]} />)}
                        </Pie>
                        <Legend formatter={v => <span style={{ color: "#374151", fontSize: 12 }}>{v}</span>} />
                        <Tooltip {...TT} formatter={(v, name) => [`Rs ${v}L`, name]} />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </Section>
              </div>
            </div>

            {/* -- Charts Row 2: Rollover (2/3) + Rev & Student Count % (1/3) -- */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2">
                <Section title="Monthly Rollover Revenue (in Lakhs)">
                  {monthlyRollover.length === 0 ? (
                    <p className="text-gray-400 text-sm py-2">No pending dues for active students in the selected period.</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={260}>
                      <BarChart data={monthlyRollover} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                        <XAxis dataKey="lbl" tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} />
                        <Tooltip {...TT} itemStyle={{ color: "#8A6F8E" }}
                          formatter={(v, name) => [
                            name === "rollover_lakhs" ? `Rs ${v}L` : v,
                            name === "rollover_lakhs" ? "Pending Dues" : "Students"
                          ]} />
                        <Bar dataKey="rollover_lakhs" name="rollover_lakhs" fill="#8A6F8E" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </Section>
              </div>

              <div className="lg:col-span-1">
                <Section title="Revenue and Student Count percentage">
                  {centreShare.length === 0 ? (
                    <p className="text-gray-400 text-sm">No data</p>
                  ) : (
                    <div className="overflow-y-auto" style={{ maxHeight: 320 }}>
                      <ResponsiveContainer width="100%" height={Math.max(260, centreShare.length * 52)}>
                        <BarChart
                          layout="vertical"
                          data={centreShare}
                          margin={{ top: 4, right: 44, left: 4, bottom: 4 }}
                          barCategoryGap="28%"
                          barGap={3}
                        >
                          <XAxis type="number" hide />
                          <YAxis
                            type="category"
                            dataKey="centre"
                            width={118}
                            tick={{ fill: "#374151", fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            {...TT}
                            formatter={(v, name) => [
                              `${v}%`,
                              name === "rev_pct" ? "Total Revenue (in Lakhs) %" : "Total Students (Count) %",
                            ]}
                          />
                          <Legend
                            formatter={(v) => (
                              <span style={{ color: "#374151", fontSize: 11 }}>
                                {v === "rev_pct" ? "Total Revenue (in Lakhs) %" : "Total Students (Count) %"}
                              </span>
                            )}
                          />
                          <Bar dataKey="rev_pct" name="rev_pct" fill="#3B5B7A" radius={[0, 3, 3, 0]} maxBarSize={14}>
                            <LabelList dataKey="rev_pct" content={<PctBarLabel />} />
                          </Bar>
                          <Bar dataKey="stu_pct" name="stu_pct" fill="#5FA8A0" radius={[0, 3, 3, 0]} maxBarSize={14}>
                            <LabelList dataKey="stu_pct" content={<PctBarLabel />} />
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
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
