import { AlertCircle, Eye, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TablePagination } from "@/components/shared/data-display/table-pagination";
import { EmptyState } from "@/components/shared/feedback/empty-state";
import {
  formatActionLabel,
  formatIstDateTime,
  formatModuleLabel,
  getActionBadgeClasses,
  type AuditLogItem,
} from "./audit-logs-types";

interface AuditLogsTableProps {
  items: AuditLogItem[];
  total: number;
  page: number;
  limit: 10 | 25 | 50 | 100;
  refreshing: boolean;
  loadError: string | null;
  unauthorized: boolean;
  hasActiveFilters: boolean;
  onRetry: () => void;
  onOpenDetails: (item: AuditLogItem) => void;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: 10 | 25 | 50 | 100) => void;
}

export function AuditLogsTable({
  items,
  total,
  page,
  limit,
  refreshing,
  loadError,
  unauthorized,
  hasActiveFilters,
  onRetry,
  onOpenDetails,
  onPageChange,
  onLimitChange,
}: AuditLogsTableProps) {
  if (loadError) {
    return (
      <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
        {unauthorized ? (
          <ShieldAlert className="size-8 text-amber-500" />
        ) : (
          <AlertCircle className="size-8 text-rose-500" />
        )}
        <p className="mt-3 text-sm font-semibold text-slate-900">{loadError}</p>
        {!unauthorized && (
          <Button
            variant="outline"
            size="sm"
            onClick={onRetry}
            className="mt-4 rounded-full"
          >
            Retry
          </Button>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-3xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-5 py-3">Date &amp; Time</th>
              <th className="px-5 py-3">Performed by</th>
              <th className="px-5 py-3">Module</th>
              <th className="px-5 py-3">Action</th>
              <th className="px-5 py-3">Activity</th>
              <th className="px-5 py-3 text-right">View Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((log) => (
              <tr
                key={log.id}
                onClick={() => onOpenDetails(log)}
                className="cursor-pointer transition hover:bg-slate-50/80"
              >
                <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-600">
                  {formatIstDateTime(log.timestamp)}
                </td>
                <td className="px-5 py-3.5">
                  <div className="font-semibold text-slate-900">
                    {log.actorName}
                  </div>
                  <div className="text-3xs font-medium text-slate-400">
                    {log.actorRole}
                  </div>
                </td>
                <td className="px-5 py-3.5 whitespace-nowrap">
                  <span className="inline-flex rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-3xs font-semibold text-slate-700">
                    {formatModuleLabel(log.module)}
                  </span>
                </td>
                <td className="px-5 py-3.5 whitespace-nowrap">
                  <span
                    className={`inline-flex rounded-md border px-2 py-0.5 text-3xs font-bold ${getActionBadgeClasses(
                      log.action,
                      log.status,
                    )}`}
                  >
                    {formatActionLabel(log.action)}
                  </span>
                </td>
                <td className="max-w-md px-5 py-3.5 text-slate-700">
                  <p className="line-clamp-2">{log.details}</p>
                </td>
                <td
                  className="px-5 py-3.5 text-right whitespace-nowrap"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => onOpenDetails(log)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-3xs font-semibold text-slate-700 transition hover:border-brand-blue/40 hover:text-brand-blue"
                  >
                    <Eye className="size-3" />
                    <span>View Details</span>
                  </button>
                </td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5">
                  <EmptyState
                    text={
                      hasActiveFilters
                        ? "No activity matches your filters."
                        : "No activity recorded yet."
                    }
                    className="py-16 text-center text-sm text-slate-500"
                  />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <TablePagination
        page={page}
        pageSize={limit}
        totalItems={total}
        onPageChange={onPageChange}
        pageSizeOptions={[10, 25, 50, 100]}
        onPageSizeChange={(nextLimit) =>
          onLimitChange(nextLimit as 10 | 25 | 50 | 100)
        }
        unitLabel="records"
        disabled={refreshing}
        className="border-t border-slate-200 bg-slate-50/50 px-5 py-3.5 sm:px-6"
      />
    </>
  );
}
