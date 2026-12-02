import { useEffect, useMemo } from "react";
import { useAnalyticsFilters } from "../context/AnalyticsFilterContext";

/** Push active dashboard branch/month filters into the analytics assistant context. */
export function useSyncAnalyticsFilters(branchIds, monthValues) {
  const { setFilters } = useAnalyticsFilters();
  const branches = useMemo(
    () => (branchIds || []).map((b) => Number(b)).filter((n) => !Number.isNaN(n) && n > 0),
    [branchIds]
  );
  const months = useMemo(() => (monthValues || []).filter(Boolean), [monthValues]);

  useEffect(() => {
    setFilters({ branches, months });
  }, [branches, months, setFilters]);
}
