import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/components/admin/admin-api";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { ApiClientError } from "@/lib/api-client";
import { downloadBlob } from "@/lib/download";
import type {
  AuditLogDetail,
  AuditLogItem,
  AuditLogPageResponse,
  DateRangePreset,
} from "./audit-logs-types";

interface UseAuditLogsOptions {
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

function resolveDateBounds(
  preset: DateRangePreset,
  customStart: string,
  customEnd: string,
): { startDate?: string; endDate?: string } {
  const now = new Date();
  if (preset === "TODAY") {
    const start = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      0,
      0,
      0,
      0,
    );
    return { startDate: start.toISOString(), endDate: now.toISOString() };
  }
  if (preset === "LAST_7_DAYS") {
    const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return { startDate: start.toISOString(), endDate: now.toISOString() };
  }
  if (preset === "LAST_30_DAYS") {
    const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    return { startDate: start.toISOString(), endDate: now.toISOString() };
  }
  if (preset === "CUSTOM") {
    return {
      startDate: customStart
        ? new Date(`${customStart}T00:00:00`).toISOString()
        : undefined,
      endDate: customEnd
        ? new Date(`${customEnd}T23:59:59.999`).toISOString()
        : undefined,
    };
  }
  return {};
}

export function useAuditLogs({ onNotice, onError }: UseAuditLogsOptions) {
  const [items, setItems] = useState<AuditLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState<10 | 25 | 50 | 100>(10);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [unauthorized, setUnauthorized] = useState(false);

  const [selectedModule, setSelectedModule] = useState<string>("ALL");
  const [selectedAction, setSelectedAction] = useState<string>("ALL");
  const [datePreset, setDatePreset] = useState<DateRangePreset>("ALL");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput.trim(), 300);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<AuditLogDetail | null>(
    null,
  );

  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const hasLoadedRef = useRef(false);

  const handleSearchChange = useCallback((value: string) => {
    setSearchInput(value);
    setPage(1);
  }, []);

  const hasActiveFilters =
    selectedModule !== "ALL" ||
    selectedAction !== "ALL" ||
    datePreset !== "ALL" ||
    Boolean(debouncedSearch);

  const buildFilterParams = useCallback(
    (includePagination: boolean) => {
      const params = new URLSearchParams();
      if (selectedModule !== "ALL") params.set("module", selectedModule);
      if (selectedAction !== "ALL") params.set("action", selectedAction);
      if (debouncedSearch) params.set("search", debouncedSearch);

      const { startDate, endDate } = resolveDateBounds(
        datePreset,
        customStartDate,
        customEndDate,
      );
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);

      if (includePagination) {
        params.set("page", String(page));
        params.set("limit", String(limit));
      }
      return params;
    },
    [
      selectedModule,
      selectedAction,
      debouncedSearch,
      datePreset,
      customStartDate,
      customEndDate,
      page,
      limit,
    ],
  );

  const fetchLogs = useCallback(
    async (quiet = false) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const seq = ++requestSeqRef.current;
      if (quiet) setRefreshing(true);
      else setLoading(true);
      setLoadError(null);
      setUnauthorized(false);

      try {
        const params = buildFilterParams(true);
        const data = await api<AuditLogPageResponse>(
          `audit-logs?${params.toString()}`,
          { signal: controller.signal },
        );
        if (controller.signal.aborted || seq !== requestSeqRef.current) return;
        hasLoadedRef.current = true;
        setItems(Array.isArray(data?.items) ? data.items : []);
        setTotal(typeof data?.total === "number" ? data.total : 0);
      } catch (err) {
        if (controller.signal.aborted || seq !== requestSeqRef.current) return;
        if (
          err instanceof ApiClientError &&
          (err.status === 401 || err.status === 403)
        ) {
          setUnauthorized(true);
          setLoadError("You do not have permission to view audit logs.");
        } else {
          setLoadError("Unable to load audit logs. Please try again.");
        }
      } finally {
        if (!controller.signal.aborted && seq === requestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [buildFilterParams],
  );

  useEffect(() => {
    const frameId = requestAnimationFrame(() => {
      void fetchLogs(hasLoadedRef.current);
    });
    return () => {
      cancelAnimationFrame(frameId);
      abortControllerRef.current?.abort();
    };
  }, [fetchLogs]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void fetchLogs(true);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [fetchLogs]);

  const handleClearFilters = useCallback(() => {
    setSelectedModule("ALL");
    setSelectedAction("ALL");
    setDatePreset("ALL");
    setCustomStartDate("");
    setCustomEndDate("");
    setSearchInput("");
    setPage(1);
  }, []);

  const handleOpenDetails = useCallback(async (item: AuditLogItem) => {
    setDrawerOpen(true);
    setDetailLoading(true);
    setDetailError(null);
    setSelectedDetail(null);
    try {
      const detail = await api<AuditLogDetail>(
        `audit-logs/${encodeURIComponent(item.id)}`,
      );
      setSelectedDetail(detail);
    } catch {
      setDetailError("Unable to load activity details. Please try again.");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const handleExportCSV = useCallback(async () => {
    setExporting(true);
    try {
      const params = buildFilterParams(false);
      const response = await fetch(
        `/api/admin/audit-logs/export?${params.toString()}`,
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        },
      );
      if (!response.ok) {
        throw new Error("Export failed");
      }
      const blob = await response.blob();
      downloadBlob(
        blob,
        `isharp-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      );
      onNotice("Audit logs exported to CSV successfully.");
      void fetchLogs(true);
    } catch {
      onError("Unable to export audit logs. Please try again.");
    } finally {
      setExporting(false);
    }
  }, [buildFilterParams, fetchLogs, onError, onNotice]);

  return {
    items,
    total,
    page,
    setPage,
    limit,
    setLimit,
    loading,
    refreshing,
    exporting,
    loadError,
    unauthorized,
    selectedModule,
    setSelectedModule,
    selectedAction,
    setSelectedAction,
    datePreset,
    setDatePreset,
    customStartDate,
    setCustomStartDate,
    customEndDate,
    setCustomEndDate,
    searchInput,
    handleSearchChange,
    hasActiveFilters,
    drawerOpen,
    setDrawerOpen,
    detailLoading,
    detailError,
    selectedDetail,
    fetchLogs,
    handleClearFilters,
    handleOpenDetails,
    handleExportCSV,
  };
}
