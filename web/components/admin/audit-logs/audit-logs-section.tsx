"use client";

import dynamic from "next/dynamic";
import { Download, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminWorkspaceContentSkeleton } from "@/components/skeletons/admin-layout-skeleton";
import { AuditLogsFilterBar } from "./audit-logs-filter-bar";
import { AuditLogsTable } from "./audit-logs-table";
import { useAuditLogs } from "./use-audit-logs";

const AuditLogDetailsDrawer = dynamic(
  () =>
    import("./audit-log-details-drawer").then((m) => m.AuditLogDetailsDrawer),
  { ssr: false },
);

interface AuditLogsSectionProps {
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function AuditLogsSection({ onNotice, onError }: AuditLogsSectionProps) {
  const {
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
  } = useAuditLogs({ onNotice, onError });

  if (loading && items.length === 0 && !loadError) {
    return <AdminWorkspaceContentSkeleton section="audit-logs" />;
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <p className="text-3xs font-semibold uppercase tracking-wider text-brand-blue">
            Security &amp; Compliance
          </p>
          <h2 className="mt-0.5 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Audit Logs
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Monitor administrative activity and system changes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={refreshing || loading}
            onClick={() => void fetchLogs(true)}
            className="gap-1.5 rounded-full bg-white"
          >
            <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={exporting || unauthorized}
            onClick={() => void handleExportCSV()}
            className="gap-1.5 rounded-full bg-white"
          >
            <Download className="size-3.5" />
            <span>{exporting ? "Exporting..." : "Export CSV"}</span>
          </Button>
        </div>
      </div>

      {/* Main Card */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <AuditLogsFilterBar
          searchInput={searchInput}
          onSearchChange={handleSearchChange}
          selectedModule={selectedModule}
          onModuleChange={(value) => {
            setSelectedModule(value);
            setPage(1);
          }}
          selectedAction={selectedAction}
          onActionChange={(value) => {
            setSelectedAction(value);
            setPage(1);
          }}
          datePreset={datePreset}
          onDatePresetChange={(value) => {
            setDatePreset(value);
            setPage(1);
          }}
          customStartDate={customStartDate}
          onCustomStartDateChange={(value) => {
            setCustomStartDate(value);
            setPage(1);
          }}
          customEndDate={customEndDate}
          onCustomEndDateChange={(value) => {
            setCustomEndDate(value);
            setPage(1);
          }}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={handleClearFilters}
        />

        <AuditLogsTable
          items={items}
          total={total}
          page={page}
          limit={limit}
          refreshing={refreshing}
          loadError={loadError}
          unauthorized={unauthorized}
          hasActiveFilters={hasActiveFilters}
          onRetry={() => void fetchLogs(false)}
          onOpenDetails={(log) => void handleOpenDetails(log)}
          onPageChange={setPage}
          onLimitChange={(nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          }}
        />
      </section>

      {drawerOpen && (
        <AuditLogDetailsDrawer
          open={drawerOpen}
          loading={detailLoading}
          error={detailError}
          detail={selectedDetail}
          onClose={() => setDrawerOpen(false)}
        />
      )}
    </div>
  );
}
