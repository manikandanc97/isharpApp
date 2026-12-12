"use client";

import {
  Check,
  Copy,
  History,
  LoaderCircle,
  Pencil,
  Phone,
  Trash2,
  Users,
} from "lucide-react";
import { TablePagination } from "@/components/shared/data-display/table-pagination";
import { EmptyState } from "@/components/shared/feedback/empty-state";
import {
  FOLLOW_UP_BADGES,
  FOLLOW_UP_LABELS,
  formatLeadDate,
  type DemoLeadRecord,
} from "./demo-leads.types";

interface DemoLeadsTableProps {
  leads: DemoLeadRecord[];
  loading: boolean;
  page: number;
  totalPages: number;
  total: number;
  copiedId: string | null;
  onPageChange: (page: number) => void;
  onCopy: (lead: DemoLeadRecord) => void;
  onEdit: (lead: DemoLeadRecord) => void;
  onOpenHistory: (lead: DemoLeadRecord) => void;
  onDelete: (lead: DemoLeadRecord) => void;
}

export function DemoLeadsTable({
  leads,
  loading,
  page,
  totalPages,
  total,
  copiedId,
  onPageChange,
  onCopy,
  onEdit,
  onOpenHistory,
  onDelete,
}: DemoLeadsTableProps) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-14 text-xs text-slate-500">
          <LoaderCircle className="size-4 animate-spin" />
          <span>Loading demo leads...</span>
        </div>
      ) : leads.length === 0 ? (
        <EmptyState
          icon={<Users className="size-8 text-slate-400" aria-hidden="true" />}
          text="No demo leads found"
          description="Prospective student leads will appear here after mobile OTP verification."
          className="py-14 text-center text-sm font-semibold text-slate-700"
        />
      ) : (
        <div
          role="region"
          aria-label="Demo leads table"
          tabIndex={0}
          className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
        >
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Mobile Number</th>
                <th className="px-4 py-3 font-semibold">First Attended</th>
                <th className="px-4 py-3 font-semibold">Last Attended</th>
                <th className="px-4 py-3 text-center font-semibold">
                  Attempts
                </th>
                <th className="px-4 py-3 font-semibold">Latest Score</th>
                <th className="px-4 py-3 font-semibold">Verification</th>
                <th className="px-4 py-3 font-semibold">Consent</th>
                <th className="px-4 py-3 font-semibold">Follow-Up</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {leads.map((lead) => {
                const canCall =
                  lead.marketingConsent && lead.verificationMethod === "SMS";
                return (
                  <tr key={lead.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-slate-900">
                      {lead.normalizedPhone}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {formatLeadDate(lead.firstAccessAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {formatLeadDate(lead.lastAccessAt)}
                    </td>
                    <td className="px-4 py-3 text-center font-semibold text-slate-800">
                      {lead.totalAttempts}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-800">
                      {lead.latestScore !== null && lead.latestMaxMarks !== null
                        ? `${lead.latestScore} / ${lead.latestMaxMarks}`
                        : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {lead.verificationMethod === "SMS" ? (
                        <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-2xs font-semibold text-emerald-700">
                          SMS Verified
                        </span>
                      ) : (
                        <span
                          title="Mock OTP verification does not confirm mobile ownership"
                          className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-2xs font-semibold text-amber-800"
                        >
                          Mock (Dev)
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {lead.marketingConsent ? (
                        <span className="font-semibold text-emerald-700">
                          Yes
                        </span>
                      ) : (
                        <span className="text-slate-400">No</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-2xs font-semibold ${FOLLOW_UP_BADGES[lead.followUpStatus]}`}
                      >
                        {FOLLOW_UP_LABELS[lead.followUpStatus]}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onCopy(lead)}
                          aria-label={`Copy mobile number ${lead.normalizedPhone}`}
                          title="Copy mobile number"
                          className="grid size-7 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                        >
                          {copiedId === lead.id ? (
                            <Check className="size-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="size-3.5" />
                          )}
                        </button>

                        {canCall ? (
                          <a
                            href={`tel:${lead.normalizedPhone}`}
                            aria-label={`Call ${lead.normalizedPhone}`}
                            title="Call prospective student"
                            className="grid size-7 place-items-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          >
                            <Phone className="size-3.5" />
                          </a>
                        ) : (
                          <span
                            title={
                              !lead.marketingConsent
                                ? "Admission call disabled: no marketing consent"
                                : "Admission call disabled: mock-verified number"
                            }
                            className="grid size-7 cursor-not-allowed place-items-center rounded-lg border border-slate-100 bg-slate-50 text-slate-300"
                          >
                            <Phone className="size-3.5" />
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => onEdit(lead)}
                          aria-label={`Edit lead ${lead.normalizedPhone}`}
                          title="Edit & update lead"
                          className="grid size-7 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                        >
                          <Pencil className="size-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenHistory(lead)}
                          aria-label={`View attempt history for ${lead.normalizedPhone}`}
                          title="View demo attempt history"
                          className="grid size-7 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                        >
                          <History className="size-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onDelete(lead)}
                          aria-label={`Delete lead ${lead.normalizedPhone}`}
                          title="Delete demo lead"
                          className="grid size-7 place-items-center rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="border-t border-slate-200 bg-surface-soft px-4 py-3">
          <TablePagination
            page={page}
            pageSize={Math.max(1, Math.ceil(total / Math.max(1, totalPages)))}
            totalItems={total}
            onPageChange={onPageChange}
            unitLabel="leads"
          />
        </div>
      )}
    </section>
  );
}
