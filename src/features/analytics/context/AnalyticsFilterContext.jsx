import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { API_BASE as API } from "../../../config";
import { filterBranchesByType } from "../utils/centreTypes";

const AnalyticsFilterContext = createContext(null);

function lockedCentreId() {
  if (sessionStorage.getItem("jk_role") !== "centre_manager") return "";
  return sessionStorage.getItem("jk_centre_id") || "";
}

export function AnalyticsFilterProvider({ children }) {
  const lockedId = lockedCentreId();
  const [filterOptions, setFilterOptions] = useState({ branches: [], months: [] });
  const [assistantFilters, setAssistantFilters] = useState({ branches: [], months: [] });
  const [centreType, setCentreType] = useState("");
  const [selBranches, setSelBranches] = useState([]);
  const [selBatches, setSelBatches] = useState([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [appliedFrom, setAppliedFrom] = useState("");
  const [appliedTo, setAppliedTo] = useState("");

  useEffect(() => {
    axios.get(`${API}/analytics/collection/filters`)
      .then(({ data }) => {
        const branches = data.branches || [];
        setFilterOptions({ branches, months: data.months || [] });
        if (lockedId) setSelBranches([String(lockedId)]);
      })
      .catch(() => {});
  }, []);

  const onCentreTypeChange = useCallback((t) => {
    if (lockedId) return;
    setCentreType(t);
    const allowed = new Set(
      filterBranchesByType(filterOptions.branches, t).map((b) => String(b.id))
    );
    setSelBranches((prev) => (t ? prev.filter((id) => allowed.has(String(id))) : prev));
  }, [filterOptions.branches, lockedId]);

  const setBranches = useCallback((value) => {
    setSelBranches(lockedId ? [String(lockedId)] : value);
  }, [lockedId]);

  const value = useMemo(() => {
    return {
      filters: assistantFilters,
      setFilters: setAssistantFilters,
      filterOptions,
      centreType,
      setCentreType,
      selBranches,
      setSelBranches: setBranches,
      selBatches,
      setSelBatches,
      fromDate,
      setFromDate,
      toDate,
      setToDate,
      appliedFrom,
      setAppliedFrom,
      appliedTo,
      setAppliedTo,
      onCentreTypeChange,
    };
  }, [
    assistantFilters,
    filterOptions,
    centreType,
    selBranches,
    selBatches,
    fromDate,
    toDate,
    appliedFrom,
    appliedTo,
    onCentreTypeChange,
    setBranches,
  ]);

  return (
    <AnalyticsFilterContext.Provider value={value}>
      {children}
    </AnalyticsFilterContext.Provider>
  );
}

export function useAnalyticsFilters() {
  const ctx = useContext(AnalyticsFilterContext);
  if (!ctx) {
    return { filters: { branches: [], months: [] }, setFilters: () => {} };
  }
  return { filters: ctx.filters, setFilters: ctx.setFilters };
}

/** Shared Centre / Batch / date filters across all analytics dashboard tabs. */
export function useDashboardFilters() {
  const ctx = useContext(AnalyticsFilterContext);
  if (!ctx) {
    throw new Error("useDashboardFilters must be used inside AnalyticsFilterProvider");
  }
  return {
    filters: ctx.filterOptions,
    centreType: ctx.centreType,
    setCentreType: ctx.setCentreType,
    selBranches: ctx.selBranches,
    setSelBranches: ctx.setSelBranches,
    selBatches: ctx.selBatches,
    setSelBatches: ctx.setSelBatches,
    fromDate: ctx.fromDate,
    setFromDate: ctx.setFromDate,
    toDate: ctx.toDate,
    setToDate: ctx.setToDate,
    appliedFrom: ctx.appliedFrom,
    setAppliedFrom: ctx.setAppliedFrom,
    appliedTo: ctx.appliedTo,
    setAppliedTo: ctx.setAppliedTo,
    onCentreTypeChange: ctx.onCentreTypeChange,
  };
}
