import { useEffect, useRef, useState } from "react";

function csvCell(value) {
  if (value == null) return "";
  const text = typeof value === "object" ? JSON.stringify(value) : String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function toCsv(rows) {
  const list = Array.isArray(rows) ? rows : [];
  if (!list.length) return "";
  const keys = [...new Set(list.flatMap((row) => Object.keys(row || {})))];
  const lines = [keys.map(csvCell).join(",")];
  for (const row of list) {
    lines.push(keys.map((key) => csvCell(row?.[key])).join(","));
  }
  return lines.join("\n");
}

export function kpisToRows(kpis, omit = []) {
  const skip = new Set(omit);
  return Object.entries(kpis || {})
    .filter(([key]) => !skip.has(key))
    .map(([metric, value]) => ({ metric, value }));
}

function fileStamp() {
  return new Date().toISOString().slice(0, 10);
}

export function exportDashboard(fileStem, sections) {
  const chunks = [];
  for (const section of sections || []) {
    const rows = section?.rows;
    if (!rows?.length) continue;
    if (section.title) chunks.push(csvCell(section.title));
    chunks.push(toCsv(rows));
    chunks.push("");
  }
  if (!chunks.length) return;
  const blob = new Blob([`\uFEFF${chunks.join("\n")}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${fileStem}-${fileStamp()}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function expandForCapture(root) {
  const touched = [];
  const walk = (node) => {
    if (!(node instanceof HTMLElement)) return;
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    const overflow = style.overflow;
    if (
      overflowY === "auto" ||
      overflowY === "scroll" ||
      overflow === "auto" ||
      overflow === "scroll" ||
      overflow === "hidden" ||
      overflowY === "hidden"
    ) {
      touched.push({
        node,
        overflow: node.style.overflow,
        overflowY: node.style.overflowY,
        height: node.style.height,
        maxHeight: node.style.maxHeight,
      });
      node.style.overflow = "visible";
      node.style.overflowY = "visible";
      node.style.height = "auto";
      node.style.maxHeight = "none";
    }
    for (const child of node.children) walk(child);
  };
  walk(root);
  return () => {
    for (const item of touched) {
      item.node.style.overflow = item.overflow;
      item.node.style.overflowY = item.overflowY;
      item.node.style.height = item.height;
      item.node.style.maxHeight = item.maxHeight;
    }
  };
}

async function canvasToPdf(canvas, fileStem) {
  const { jsPDF } = await import("jspdf");
  const imgData = canvas.toDataURL("image/png", 1.0);
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 6;
  const usableW = pageW - margin * 2;
  const usableH = pageH - margin * 2;
  const imgW = usableW;
  const imgH = (canvas.height * usableW) / canvas.width;

  if (imgH <= usableH) {
    pdf.addImage(imgData, "PNG", margin, margin, imgW, imgH);
  } else {
    const pagePxH = Math.max(1, Math.floor((usableH / imgW) * canvas.width));
    let y = 0;
    let page = 0;
    while (y < canvas.height) {
      if (page > 0) pdf.addPage();
      const sliceH = Math.min(pagePxH, canvas.height - y);
      const slice = document.createElement("canvas");
      slice.width = canvas.width;
      slice.height = sliceH;
      slice.getContext("2d").drawImage(
        canvas,
        0, y, canvas.width, sliceH,
        0, 0, canvas.width, sliceH,
      );
      const sliceMmH = (sliceH * usableW) / canvas.width;
      pdf.addImage(slice.toDataURL("image/png", 1.0), "PNG", margin, margin, imgW, sliceMmH);
      y += sliceH;
      page += 1;
    }
  }
  pdf.save(`${fileStem}-${fileStamp()}.pdf`);
}

export async function exportDashboardPdf(fileStem, root) {
  if (!root) return;
  const html2canvas = (await import("html2canvas")).default;
  const restore = expandForCapture(root);
  try {
    const canvas = await html2canvas(root, {
      scale: 2,
      useCORS: true,
      backgroundColor: "#f9fafb",
      logging: false,
      windowWidth: Math.max(root.scrollWidth, root.clientWidth),
      windowHeight: Math.max(root.scrollHeight, root.clientHeight),
    });
    await canvasToPdf(canvas, fileStem);
  } finally {
    restore();
  }
}

export function ExportButton({ fileStem, sections, disabled }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const wrapRef = useRef(null);
  const hasRows = (sections || []).some((section) => section?.rows?.length);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (!wrapRef.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const exportPdf = async () => {
    const root = wrapRef.current?.closest("[data-dashboard-export]");
    if (!root) return;
    setBusy(true);
    setOpen(false);
    try {
      await exportDashboardPdf(fileStem, root);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative" ref={wrapRef} data-html2canvas-ignore>
      <button
        type="button"
        disabled={disabled || busy}
        onClick={() => setOpen((value) => !value)}
        className="px-4 py-2 bg-white border border-gray-300 hover:border-blue-500 text-gray-700 text-sm rounded-lg font-medium transition-colors disabled:opacity-50"
      >
        {busy ? "Exporting..." : "Export"}
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-50 min-w-[140px] bg-white border border-gray-200 rounded-lg shadow-lg py-1">
          <button
            type="button"
            disabled={!hasRows}
            onClick={() => {
              exportDashboard(fileStem, sections);
              setOpen(false);
            }}
            className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            CSV
          </button>
          <button
            type="button"
            onClick={exportPdf}
            className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
          >
            PDF
          </button>
        </div>
      )}
    </div>
  );
}
