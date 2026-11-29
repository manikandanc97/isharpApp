"use client";

import { ArrowRight, ChevronRight, type LucideIcon } from "lucide-react";
import type { Membership } from "./admin-types";
import { Stack } from "@/components/layout/layout-primitives";
import { initials, formatDate, titleCase } from "@/lib/format";
import { TablePagination } from "@/components/shared/data-display/table-pagination";

export { initials, formatDate, titleCase, TablePagination };

export function LightLuxuryPanel({
  title,
  description,
  action,
  onAction,
  headerAction,
  className = "",
  children,
}: {
  title: string;
  description?: string;
  action?: string;
  onAction?: () => void;
  headerAction?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 ${className}`}
    >
      <Stack gap="md">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold tracking-tight text-slate-900 sm:text-base">
              {title}
            </h3>
            {description && (
              <p className="text-xs font-normal text-slate-400">{description}</p>
            )}
          </div>
          {headerAction ??
            (action && (
              <button
                onClick={onAction}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-blue hover:text-brand-blue-hover hover:underline cursor-pointer transition-colors"
              >
                <span>{action}</span>
                <ChevronRight className="size-3.5" />
              </button>
            ))}
        </div>
        {children}
      </Stack>
    </section>
  );
}

export function QuickControlButton({
  icon: Icon,
  title,
  subtitle,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="group flex w-full items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/50 p-3 text-left transition hover:border-blue-200 hover:bg-blue-50/40 active:scale-98 cursor-pointer"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-blue-50 text-brand-blue transition group-hover:bg-brand-blue group-hover:text-white">
          <Icon className="size-4" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-slate-800 group-hover:text-brand-blue transition-colors">
            {title}
          </p>
          <p className="truncate text-[11px] text-slate-400">{subtitle}</p>
        </div>
      </div>
      <ArrowRight className="size-3.5 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-brand-blue" />
    </button>
  );
}

export function LightField({
  label,
  value,
  onChange,
  placeholder,
  className = "",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
}) {
  return (
    <label className={`grid gap-1 ${className}`}>
      <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none transition focus:border-brand-blue focus:ring-2 focus:ring-blue-100 sm:text-sm"
      />
    </label>
  );
}

export function LightStatusBadge({
  status,
}: {
  status: Membership["status"] | Membership["paymentStatus"];
}) {
  const styles: Record<
    Membership["status"] | Membership["paymentStatus"],
    string
  > = {
    PENDING: "bg-amber-50 text-amber-700 ring-amber-200/80",
    VERIFIED: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
    PAID: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
    NOT_REQUIRED: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
    REJECTED: "bg-red-50 text-red-700 ring-red-200/80",
    EXPIRED: "bg-red-50 text-red-700 ring-red-200/80",
    REVOKED: "bg-slate-100 text-slate-600 ring-slate-200/80",
    CANCELLED: "bg-slate-100 text-slate-600 ring-slate-200/80",
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ring-1 ${styles[status]}`}
    >
      <span
        className={`size-1.5 rounded-full ${
          status === "VERIFIED" || status === "PAID" || status === "NOT_REQUIRED"
            ? "bg-emerald-500"
            : status === "PENDING"
              ? "bg-amber-500"
              : status === "REJECTED" || status === "EXPIRED"
                ? "bg-red-500"
                : "bg-slate-400"
        }`}
      />
      {titleCase(status)}
    </span>
  );
}
