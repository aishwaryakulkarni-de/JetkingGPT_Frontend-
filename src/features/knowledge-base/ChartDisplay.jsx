import { useState } from "react";
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer, ScatterChart, Scatter,
  ComposedChart, ReferenceLine,
} from "recharts";

const COLORS = [
  "#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6",
  "#06b6d4", "#f97316", "#ec4899", "#14b8a6", "#a855f7",
  "#84cc16", "#fb923c", "#e879f9", "#34d399", "#60a5fa",
];

// Normalize data so x_key and y_key always match actual object keys
function normalizeData(rawData, x_key, y_key) {
  if (!rawData || rawData.length === 0) return { data: [], x_key, y_key };
  const sample = rawData[0];
  const keys = Object.keys(sample);

  // Agent sometimes uses literal "x_key"/"y_key" as object keys instead of column names
  const hasLiteralKeys = keys.includes("x_key") || keys.includes("y_key");

  const findKey = (target) => {
    if (hasLiteralKeys) {
      // Map x_key->x_key, y_key->y_key regardless of actual column name
      const isX = target === x_key;
      if (isX && keys.includes("x_key")) return "x_key";
      if (!isX && keys.includes("y_key")) return "y_key";
    }
    if (keys.includes(target)) return target;
    const lower = target.toLowerCase();
    return keys.find((k) => k.toLowerCase() === lower) || keys[0];
  };

  const realX = findKey(x_key);
  const realY = findKey(y_key);

  const normalized = rawData.map((row) => {
    const xVal = row[realX] ?? row[x_key] ?? "";
    const rawY = row[realY] ?? row[y_key] ?? 0;
    const yVal = typeof rawY === "number" ? rawY : parseFloat(rawY) || 0;
    return { [x_key]: xVal, [y_key]: yVal };
  });

  return { data: normalized, x_key, y_key };
}

function formatValue(v) {
  if (typeof v !== "number") return v;
  if (Math.abs(v) >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)}B`;
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (Math.abs(v) >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return v.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-gray-300 rounded-xl p-3 shadow-2xl text-sm min-w-[160px]">
      <p className="text-gray-700 mb-2 font-semibold">{label}</p>
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color }} className="text-sm">
          {p.name}: <span className="font-bold">{formatValue(p.value)}</span>
        </p>
      ))}
    </div>
  );
};

const PieTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const { name, value, percent } = payload[0];
  return (
    <div className="bg-white border border-gray-300 rounded-xl p-3 shadow-2xl text-sm">
      <p className="text-gray-700 font-semibold mb-1">{name}</p>
      <p style={{ color: payload[0].payload.fill }}>
        {formatValue(value)}
        <span className="text-gray-500 ml-2">({(percent * 100).toFixed(1)}%)</span>
      </p>
    </div>
  );
};

function buildWaterfallData(data, x_key, y_key) {
  let running = 0;
  return data.map((row) => {
    const val = Number(row[y_key]) || 0;
    const base = running;
    running += val;
    return { ...row, _base: val >= 0 ? base : running, _size: Math.abs(val), _positive: val >= 0 };
  });
}

export default function ChartDisplay({ chart }) {
  const [expanded, setExpanded] = useState(false);

  if (!chart || !chart.data || chart.data.length === 0) return null;

  const { type = "bar", title } = chart;
  const norm = normalizeData(chart.data, chart.x_key, chart.y_key);
  const { data, x_key, y_key } = norm;

  if (!data.length) return null;

  const height = expanded ? 600 : 420;
  const longLabels = data.some((d) => String(d[x_key] ?? "").length > 8);
  const manyBars = data.length > 8;

  const bottomMargin = manyBars || longLabels ? 90 : 50;
  const commonProps = {
    data,
    margin: { top: 20, right: 30, left: 10, bottom: bottomMargin },
  };

  const xAxis = (
    <XAxis
      dataKey={x_key}
      stroke="#334155"
      tick={{ fill: "#94a3b8", fontSize: 11 }}
      angle={manyBars || longLabels ? -35 : 0}
      textAnchor={manyBars || longLabels ? "end" : "middle"}
      interval={0}
    />
  );

  const yAxis = (
    <YAxis
      stroke="#334155"
      tick={{ fill: "#94a3b8", fontSize: 11 }}
      tickFormatter={formatValue}
      width={80}
    />
  );

  const grid = <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />;
  const legend = <Legend wrapperStyle={{ color: "#94a3b8", fontSize: 12, paddingTop: 8 }} />;

  let chartEl;

  // ── Pie / Donut ─────────────────────────────────────────────────────────────
  if (type === "pie" || type === "donut") {
    const outerR = expanded ? 200 : 150;
    const innerR = outerR * 0.45;
    chartEl = (
      <PieChart margin={{ top: 10, right: 20, left: 20, bottom: 10 }}>
        <Pie
          data={data} dataKey={y_key} nameKey={x_key}
          cx="50%" cy="50%"
          outerRadius={outerR} innerRadius={innerR}
          paddingAngle={2}
          label={({ name, percent }) =>
            percent > 0.04 ? `${String(name).slice(0, 14)} ${(percent * 100).toFixed(1)}%` : ""
          }
          labelLine={{ stroke: "#475569", strokeWidth: 1 }}
        >
          {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
        </Pie>
        <Tooltip content={<PieTooltip />} />
        <Legend wrapperStyle={{ color: "#94a3b8", fontSize: 12 }} />
      </PieChart>
    );

  // ── Line ────────────────────────────────────────────────────────────────────
  } else if (type === "line") {
    chartEl = (
      <LineChart {...commonProps}>
        {grid}{xAxis}{yAxis}
        <Tooltip content={<CustomTooltip />} />
        {legend}
        <Line
          type="monotone" dataKey={y_key} stroke="#3b82f6" strokeWidth={2.5}
          dot={{ fill: "#3b82f6", r: 4, strokeWidth: 0 }}
          activeDot={{ r: 7, stroke: "#fff", strokeWidth: 2 }}
        />
      </LineChart>
    );

  // ── Area ────────────────────────────────────────────────────────────────────
  } else if (type === "area") {
    chartEl = (
      <AreaChart {...commonProps}>
        {grid}{xAxis}{yAxis}
        <Tooltip content={<CustomTooltip />} />
        {legend}
        <defs>
          <linearGradient id="aGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
          </linearGradient>
        </defs>
        <Area
          type="monotone" dataKey={y_key} stroke="#3b82f6" strokeWidth={2.5}
          fill="url(#aGrad)" activeDot={{ r: 7, stroke: "#fff", strokeWidth: 2 }}
        />
      </AreaChart>
    );

  // ── Horizontal Bar ──────────────────────────────────────────────────────────
  } else if (type === "bar_horizontal") {
    chartEl = (
      <BarChart
        data={data} layout="vertical"
        margin={{ top: 10, right: 40, left: 120, bottom: 10 }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
        <XAxis type="number" stroke="#334155" tick={{ fill: "#94a3b8", fontSize: 11 }} tickFormatter={formatValue} />
        <YAxis type="category" dataKey={x_key} stroke="#334155" tick={{ fill: "#94a3b8", fontSize: 11 }} width={110} />
        <Tooltip content={<CustomTooltip />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
        {legend}
        <Bar dataKey={y_key} radius={[0, 6, 6, 0]} maxBarSize={40}>
          {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
        </Bar>
      </BarChart>
    );

  // ── Scatter ─────────────────────────────────────────────────────────────────
  } else if (type === "scatter") {
    const scatterData = data.map((d) => ({ x: d[x_key], y: d[y_key] }));
    chartEl = (
      <ScatterChart margin={{ top: 20, right: 30, left: 10, bottom: 50 }}>
        {grid}
        <XAxis type="number" dataKey="x" name={x_key} stroke="#334155" tick={{ fill: "#94a3b8", fontSize: 11 }} tickFormatter={formatValue} />
        <YAxis type="number" dataKey="y" name={y_key} stroke="#334155" tick={{ fill: "#94a3b8", fontSize: 11 }} tickFormatter={formatValue} width={80} />
        <Tooltip cursor={{ strokeDasharray: "3 3" }} content={({ active, payload }) => {
          if (!active || !payload?.length) return null;
          return (
            <div className="bg-white border border-gray-300 rounded-xl p-3 shadow-2xl text-sm">
              <p style={{ color: "#3b82f6" }}>{x_key}: <b>{formatValue(payload[0]?.value)}</b></p>
              <p style={{ color: "#10b981" }}>{y_key}: <b>{formatValue(payload[1]?.value)}</b></p>
            </div>
          );
        }} />
        {legend}
        <Scatter data={scatterData} name={y_key} fill="#3b82f6" opacity={0.8} />
      </ScatterChart>
    );

  // ── Waterfall ───────────────────────────────────────────────────────────────
  } else if (type === "waterfall") {
    const wData = buildWaterfallData(data, x_key, y_key);
    chartEl = (
      <ComposedChart data={wData} margin={{ top: 20, right: 30, left: 10, bottom: bottomMargin }}>
        {grid}
        <XAxis dataKey={x_key} stroke="#334155" tick={{ fill: "#94a3b8", fontSize: 11 }}
          angle={manyBars ? -35 : 0} textAnchor={manyBars ? "end" : "middle"} interval={0} />
        <YAxis stroke="#334155" tick={{ fill: "#94a3b8", fontSize: 11 }} tickFormatter={formatValue} width={80} />
        <Tooltip content={<CustomTooltip />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
        <ReferenceLine y={0} stroke="#475569" />
        <Bar dataKey="_base" stackId="w" fill="transparent" legendType="none" />
        <Bar dataKey="_size" stackId="w" radius={[4, 4, 0, 0]} maxBarSize={60}>
          {wData.map((d, i) => <Cell key={i} fill={d._positive ? "#10b981" : "#ef4444"} />)}
        </Bar>
      </ComposedChart>
    );

  // ── Default: Bar ────────────────────────────────────────────────────────────
  } else {
    chartEl = (
      <BarChart {...commonProps}>
        {grid}{xAxis}{yAxis}
        <Tooltip content={<CustomTooltip />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
        {legend}
        <Bar dataKey={y_key} radius={[6, 6, 0, 0]} maxBarSize={60}>
          {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
        </Bar>
      </BarChart>
    );
  }

  return (
    <div className="mt-3 w-full bg-gray-50/60 rounded-xl border border-gray-200 overflow-hidden">
      <div className="flex items-center justify-between px-5 pt-4 pb-1">
        {title && <p className="text-gray-700 font-semibold text-sm truncate max-w-[80%]">{title}</p>}
        <button
          onClick={() => setExpanded(!expanded)}
          className="ml-auto text-xs text-gray-500 hover:text-gray-700 border border-gray-300 hover:border-slate-400 rounded-lg px-3 py-1.5 transition-colors flex items-center gap-1.5 flex-shrink-0"
        >
          {expanded
            ? <><svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" /></svg>Collapse</>
            : <><svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>Expand</>}
        </button>
      </div>
      <div className="px-2 pb-4">
        <ResponsiveContainer width="100%" height={height}>
          {chartEl}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
