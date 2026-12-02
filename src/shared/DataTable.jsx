import { useState } from "react";
import * as XLSX from "xlsx";

const PAGE_SIZE = 15;

function formatCell(cell) {
  if (cell === null || cell === undefined) return <span className="text-gray-400 italic">-</span>;
  if (typeof cell === "number") {
    // Integer values — show without decimals and with locale commas
    if (Number.isInteger(cell)) return cell.toLocaleString();
    // Float — 2 decimal places max
    return cell.toLocaleString(undefined, { maximumFractionDigits: 2 });
  }
  if (typeof cell === "string" && /^\d{4}-\d{2}-\d{2}T/.test(cell)) {
    return new Date(cell).toLocaleDateString("en-IN", { year: "numeric", month: "short", day: "numeric" });
  }
  return String(cell);
}

function exportToExcel(columns, rows) {
  const data = rows.map((row) =>
    Object.fromEntries(columns.map((col, i) => [col, row[i] ?? ""]))
  );
  const ws = XLSX.utils.json_to_sheet(data, { header: columns });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Results");

  // Auto-size columns
  const colWidths = columns.map((col) => {
    const maxLen = Math.max(
      col.length,
      ...rows.map((r) => String(r[columns.indexOf(col)] ?? "").length)
    );
    return { wch: Math.min(maxLen + 2, 40) };
  });
  ws["!cols"] = colWidths;

  const timestamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `banking_data_${timestamp}.xlsx`);
}

export default function DataTable({ table }) {
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");

  if (!table || !table.columns?.length || !table.rows?.length) return null;

  const filtered = search.trim()
    ? table.rows.filter((row) =>
        row.some((cell) => String(cell ?? "").toLowerCase().includes(search.toLowerCase()))
      )
    : table.rows;

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const pageRows = filtered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
  const showExport = table.rows.length > PAGE_SIZE;

  const handleSearch = (e) => { setSearch(e.target.value); setPage(0); };

  return (
    <div className="w-full mt-2 rounded-xl border border-gray-300 overflow-hidden">
      {/* Header bar */}
      <div className="flex items-center justify-between px-3 py-2 bg-gray-100/60 border-b border-gray-300 gap-3 flex-wrap">
        <span className="text-xs text-gray-500 font-medium">
          {filtered.length !== table.rows.length
            ? `${filtered.length} of ${table.rows.length} rows`
            : `${table.rows.length} row${table.rows.length !== 1 ? "s" : ""}`}
        </span>

        <div className="flex items-center gap-2 ml-auto">
          {table.rows.length > 5 && (
            <input
              value={search}
              onChange={handleSearch}
              placeholder="Search…"
              className="bg-white border border-gray-300 rounded-lg px-3 py-1 text-xs text-gray-700 placeholder-slate-500 focus:outline-none focus:border-blue-500 w-36"
            />
          )}

          {showExport && (
            <button
              onClick={() => exportToExcel(table.columns, table.rows)}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 text-white transition-colors whitespace-nowrap"
              title="Download all rows as Excel"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
              Export Excel
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-100">
              {table.columns.map((col, i) => (
                <th key={i} className="px-4 py-2 text-left text-gray-700 font-semibold whitespace-nowrap border-b border-gray-300 text-xs uppercase tracking-wide">
                  {col.replace(/_/g, " ")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={table.columns.length} className="px-4 py-6 text-center text-gray-400 text-sm">
                  No matching rows
                </td>
              </tr>
            ) : pageRows.map((row, ri) => (
              <tr key={ri} className={`border-b border-gray-200/40 ${ri % 2 === 0 ? "bg-gray-50/30" : "bg-white/10"} hover:bg-gray-100/30 transition-colors`}>
                {row.map((cell, ci) => (
                  <td key={ci} className="px-4 py-2 text-gray-600 whitespace-nowrap text-sm">
                    {formatCell(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-3 py-2 bg-gray-50/40 border-t border-gray-200">
          <button
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={page === 0}
            className="px-3 py-1 rounded-lg text-xs bg-gray-100 text-gray-600 disabled:opacity-40 hover:bg-gray-200 transition-colors"
          >
            Previous
          </button>
          <span className="text-xs text-gray-500">
            Page {page + 1} of {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            disabled={page === totalPages - 1}
            className="px-3 py-1 rounded-lg text-xs bg-gray-100 text-gray-600 disabled:opacity-40 hover:bg-gray-200 transition-colors"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
