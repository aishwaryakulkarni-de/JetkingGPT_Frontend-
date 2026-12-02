const SELECT_CLASS =
  "bg-gray-100 border border-gray-300 hover:border-blue-500 rounded-lg px-3 py-2 text-sm text-gray-700 focus:outline-none focus:border-blue-500 transition-colors cursor-pointer min-w-[140px]";

export function CentreTypeSelect({ value, onChange, compact = false }) {
  return (
    <div>
      <p className="text-gray-500 text-xs mb-1 font-semibold uppercase tracking-wider">Centre Type</p>
      <select
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        className={compact ? `${SELECT_CLASS} text-xs py-1.5 min-w-[120px]` : SELECT_CLASS}
      >
        <option value="">All</option>
        <option value="Owned">Owned</option>
        <option value="Franchisee">Franchisee</option>
      </select>
    </div>
  );
}
