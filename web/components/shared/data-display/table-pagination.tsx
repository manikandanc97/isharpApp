"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface TablePaginationProps {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  pageSizeOptions?: readonly number[];
  onPageSizeChange?: (pageSize: number) => void;
  unitLabel?: string;
  disabled?: boolean;
  className?: string;
}

export function TablePagination({
  page,
  pageSize,
  totalItems,
  onPageChange,
  pageSizeOptions,
  onPageSizeChange,
  unitLabel,
  disabled = false,
  className = "",
}: TablePaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems <= 0 && !onPageSizeChange) return null;

  const firstItem = totalItems === 0 ? 0 : Math.min((page - 1) * pageSize + 1, totalItems);
  const lastItem = Math.min(page * pageSize, totalItems);
  const pageNumbers = Array.from(
    { length: Math.min(5, totalPages) },
    (_, index) => {
      if (totalPages <= 5) return index + 1;
      const start = Math.min(Math.max(page - 2, 1), totalPages - 4);
      return start + index;
    },
  );

  return (
    <nav
      className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${className}`}
      aria-label="Table pagination"
    >
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-xs font-medium text-slate-500">
          Showing <span className="font-semibold text-slate-800">{firstItem}</span>–
          <span className="font-semibold text-slate-800">{lastItem}</span> of{" "}
          <span className="font-semibold text-slate-800">{totalItems}</span>
          {unitLabel ? ` ${unitLabel}` : ""}
        </p>
        {pageSizeOptions && onPageSizeChange && (
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500">Rows:</span>
            <Select
              value={String(pageSize)}
              onValueChange={(value) => {
                if (value) onPageSizeChange(Number(value));
              }}
            >
              <SelectTrigger
                aria-label="Page size"
                size="sm"
                className="h-8 w-[72px] rounded-lg border-slate-200 px-2.5 text-xs font-medium text-slate-700"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {pageSizeOptions.map((opt) => (
                  <SelectItem key={opt} value={String(opt)}>
                    {opt}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
      {(totalPages > 1 || Boolean(onPageSizeChange)) && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1 || disabled}
            onClick={() => onPageChange(page - 1)}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Previous page"
          >
            <ChevronLeft className="size-3.5" />
            <span className="hidden sm:inline">Previous</span>
          </button>
          {pageNumbers.map((pageNumber) => (
            <button
              key={pageNumber}
              type="button"
              disabled={disabled}
              onClick={() => onPageChange(pageNumber)}
              className={`grid size-8 place-items-center rounded-full border text-xs font-medium transition ${
                pageNumber === page
                  ? "border-brand-blue bg-brand-blue text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:bg-blue-50 hover:text-brand-blue"
              }`}
              aria-label={`Go to page ${pageNumber}`}
              aria-current={pageNumber === page ? "page" : undefined}
            >
              {pageNumber}
            </button>
          ))}
          <button
            type="button"
            disabled={page >= totalPages || disabled}
            onClick={() => onPageChange(page + 1)}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Next page"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="size-3.5" />
          </button>
        </div>
      )}
    </nav>
  );
}
