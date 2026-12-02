import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { API_BASE as API } from "../../../config";
import { useDashboardFilters } from "../context/AnalyticsFilterContext";

/** Load batches for the currently selected centre(s). Empty until a centre is picked. */
export function useBatchFilter(centreIds) {
  const { selBatches, setSelBatches } = useDashboardFilters();
  const centreKey = (centreIds || []).map(String).filter(Boolean).sort().join(",");
  const [batches, setBatches] = useState([]);

  useEffect(() => {
    if (!centreKey) {
      setBatches([]);
      setSelBatches([]);
      return;
    }
    let cancelled = false;
    axios.get(`${API}/analytics/batches`, { params: { centers: centreKey } })
      .then(({ data }) => {
        if (!cancelled) setBatches(data.batches || []);
      })
      .catch(() => {
        if (!cancelled) setBatches([]);
      });
    return () => { cancelled = true; };
  }, [centreKey, setSelBatches]);

  useEffect(() => {
    if (!centreKey) return;
    if (!batches.length) return;
    const allowed = new Set(batches.map((b) => String(b.id)));
    setSelBatches((prev) => prev.filter((id) => allowed.has(String(id))));
  }, [centreKey, batches, setSelBatches]);

  const multiCentre = useMemo(
    () => new Set(batches.map((b) => String(b.center_id))).size > 1,
    [batches]
  );
  const batchOptions = useMemo(
    () => batches.map((b) => ({
      value: String(b.id),
      label: multiCentre && b.centre_name ? `${b.centre_name} · ${b.name}` : b.name,
    })),
    [batches, multiCentre]
  );

  return {
    selBatches,
    setSelBatches,
    batchOptions,
    hasCentres: Boolean(centreKey),
  };
}
