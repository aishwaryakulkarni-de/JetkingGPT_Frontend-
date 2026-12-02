import { useState } from "react";

export function BatchSelect({ options, selected, onChange, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const toggle = (val) => {
    onChange(selected.includes(val) ? selected.filter((v) => v !== val) : [...selected, val]);
    setOpen(false);
    setQuery("");
  };
  const display = disabled
    ? "Select a centre first"
    : selected.length === 0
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
      <p className="text-gray-500 text-xs mb-1 font-semibold uppercase tracking-wider">Batch</p>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setOpen((v) => !v);
          setQuery("");
        }}
        className={`flex items-center gap-2 bg-gray-100 border border-gray-300 rounded-lg px-3 py-2 text-sm min-w-[180px] transition-colors ${
          disabled ? "text-gray-400 cursor-not-allowed" : "text-gray-700 hover:border-blue-500"
        }`}
      >
        <span className="flex-1 text-left truncate">{display}</span>
        {selected.length > 0 && !disabled && (
          <span
            role="button"
            title="Clear batch"
            onClick={(e) => { e.stopPropagation(); onChange([]); setOpen(false); setQuery(""); }}
            className="text-gray-400 hover:text-gray-700 text-base leading-none px-0.5"
          >×</span>
        )}
        <svg xmlns="http://www.w3.org/2000/svg" className={`w-4 h-4 text-gray-500 transition-transform ${open ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {selectedItems.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1 max-w-[260px]">
          {selectedItems.map((opt) => (
            <span key={opt.value} className="inline-flex items-center gap-1 max-w-full bg-blue-50 text-blue-800 border border-blue-200 rounded-full px-2 py-0.5 text-xs">
              <span className="truncate">{opt.label}</span>
              <button type="button" title={`Remove ${opt.label}`} onClick={() => remove(opt.value)} className="text-blue-600 hover:text-blue-900 leading-none">×</button>
            </span>
          ))}
        </div>
      )}
      {open && !disabled && (
        <div className="absolute z-50 top-full mt-1 left-0 bg-white border border-gray-300 rounded-xl shadow-2xl min-w-[240px] max-h-64 overflow-y-auto">
          <div className="sticky top-0 bg-white border-b border-gray-200 p-2">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              placeholder="Search batch"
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
            <p className="px-3 py-2 text-sm text-gray-400">No batches found</p>
          )}
        </div>
      )}
    </div>
  );
}
