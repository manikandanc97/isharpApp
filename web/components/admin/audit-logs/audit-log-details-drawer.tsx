"use client";

import { useEffect, useRef } from "react";
import { AlertCircle, CheckCircle2, Loader2, X } from "lucide-react";
import {
  formatActionLabel,
  formatFieldLabel,
  formatFieldValue,
  formatIstDateTime,
  formatModuleLabel,
  getActionBadgeClasses,
  type AuditLogDetail,
} from "./audit-logs-types";

interface AuditLogDetailsDrawerProps {
  open: boolean;
  loading: boolean;
  error: string | null;
  detail: AuditLogDetail | null;
  onClose: () => void;
}

export function AuditLogDetailsDrawer({
  open,
  loading,
  error,
  detail,
  onClose,
}: AuditLogDetailsDrawerProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const changedKeys = Array.from(
    new Set([
      ...Object.keys(detail?.previousValues ?? {}),
      ...Object.keys(detail?.newValues ?? {}),
    ]),
  );

  const metadataEntries = Object.entries(detail?.metadata ?? {});

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="audit-drawer-title"
    >
      <div
        className="flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <p className="text-3xs font-semibold uppercase tracking-wider text-brand-blue">
              Activity Details
            </p>
            <h3
              id="audit-drawer-title"
              className="mt-0.5 text-base font-bold text-slate-900"
            >
              {detail ? formatActionLabel(detail.action) : "Audit Record"}
            </h3>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close activity details"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-blue/30"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-xs">
          {loading && (
            <div className="flex items-center justify-center py-16 text-slate-500 gap-2">
              <Loader2 className="size-4 animate-spin" />
              <span>Loading activity details...</span>
            </div>
          )}

          {!loading && error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-700 flex items-start gap-2.5">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <p>{error}</p>
            </div>
          )}

          {!loading && !error && detail && (
            <>
              {/* Activity Description & Badges */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex rounded-md border px-2 py-0.5 text-3xs font-bold ${getActionBadgeClasses(
                      detail.action,
                      detail.status,
                    )}`}
                  >
                    {formatActionLabel(detail.action)}
                  </span>
                  <span className="inline-flex rounded-md border border-slate-200 bg-white px-2 py-0.5 text-3xs font-semibold text-slate-700">
                    {formatModuleLabel(detail.module)}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-3xs font-semibold ${
                      detail.status === "FAILED"
                        ? "border-rose-200 bg-rose-50 text-rose-700"
                        : "border-emerald-200 bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {detail.status === "FAILED" ? (
                      <AlertCircle className="size-3" />
                    ) : (
                      <CheckCircle2 className="size-3" />
                    )}
                    {detail.status}
                  </span>
                </div>
                <p className="text-sm font-medium leading-relaxed text-slate-900">
                  {detail.details}
                </p>
              </div>

              {/* Core Fields */}
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-3">
                  <dt className="text-3xs font-semibold uppercase tracking-wider text-slate-400">
                    Performed By
                  </dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {detail.actorName}
                  </dd>
                  <dd className="text-3xs text-slate-500">{detail.actorEmail}</dd>
                </div>

                <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-3">
                  <dt className="text-3xs font-semibold uppercase tracking-wider text-slate-400">
                    Actor Role
                  </dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {detail.actorRole}
                  </dd>
                </div>

                <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-3 sm:col-span-2">
                  <dt className="text-3xs font-semibold uppercase tracking-wider text-slate-400">
                    Date &amp; Time (IST)
                  </dt>
                  <dd className="mt-1 font-medium text-slate-900">
                    {formatIstDateTime(detail.timestamp, true)}
                  </dd>
                </div>

                {(detail.targetEntityType || detail.targetEntityName) && (
                  <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-3">
                    <dt className="text-3xs font-semibold uppercase tracking-wider text-slate-400">
                      Target Entity
                    </dt>
                    <dd className="mt-1 font-semibold text-slate-900">
                      {detail.targetEntityName || detail.targetEntityType}
                    </dd>
                    {detail.targetEntityType && detail.targetEntityName && (
                      <dd className="text-3xs text-slate-500">
                        {detail.targetEntityType}
                      </dd>
                    )}
                  </div>
                )}

                {detail.targetEntityId && (
                  <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-3">
                    <dt className="text-3xs font-semibold uppercase tracking-wider text-slate-400">
                      Target ID
                    </dt>
                    <dd className="mt-1 break-all font-mono text-3xs text-slate-700">
                      {detail.targetEntityId}
                    </dd>
                  </div>
                )}

                {detail.ipAddress && (
                  <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-3">
                    <dt className="text-3xs font-semibold uppercase tracking-wider text-slate-400">
                      IP Address
                    </dt>
                    <dd className="mt-1 font-mono text-3xs text-slate-700">
                      {detail.ipAddress}
                    </dd>
                  </div>
                )}

                {detail.requestId && (
                  <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-3">
                    <dt className="text-3xs font-semibold uppercase tracking-wider text-slate-400">
                      Request ID
                    </dt>
                    <dd className="mt-1 break-all font-mono text-3xs text-slate-700">
                      {detail.requestId}
                    </dd>
                  </div>
                )}
              </dl>

              {/* Changed Fields */}
              {changedKeys.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-3xs font-semibold uppercase tracking-wider text-slate-500">
                    Field Changes
                  </h4>
                  <div className="overflow-hidden rounded-xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-3xs font-semibold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Field</th>
                          <th className="px-3 py-2">Previous</th>
                          <th className="px-3 py-2">New</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {changedKeys.map((key) => (
                          <tr key={key}>
                            <td className="px-3 py-2 font-medium text-slate-700">
                              {formatFieldLabel(key)}
                            </td>
                            <td className="px-3 py-2 text-slate-500 break-words">
                              {formatFieldValue(detail.previousValues?.[key])}
                            </td>
                            <td className="px-3 py-2 font-medium text-slate-900 break-words">
                              {formatFieldValue(detail.newValues?.[key])}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Metadata / Bulk Operation Summary */}
              {metadataEntries.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-3xs font-semibold uppercase tracking-wider text-slate-500">
                    Operation Summary
                  </h4>
                  <dl className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3">
                    {metadataEntries.map(([key, val]) => (
                      <div key={key}>
                        <dt className="text-3xs text-slate-500">
                          {formatFieldLabel(key)}
                        </dt>
                        <dd className="font-semibold text-slate-900">
                          {formatFieldValue(val)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
