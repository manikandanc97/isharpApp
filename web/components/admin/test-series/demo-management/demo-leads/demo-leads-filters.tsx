"use client";

import dynamic from "next/dynamic";
import type { DateRange } from "react-day-picker";
import { CalendarIcon, X } from "lucide-react";
import { SearchInput } from "@/components/shared/inputs/search-input";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatLeadDate } from "./demo-leads.types";

const Calendar = dynamic(
  () => import("@/components/ui/calendar").then((m) => m.Calendar),
  {
    ssr: false,
    loading: () => <div className="h-[280px] w-[264px] animate-pulse rounded-md bg-muted/40" />,
  },
);

interface DemoLeadsFiltersProps {
  query: string;
  onQueryChange: (value: string) => void;
  followUpFilter: string;
  onFollowUpFilterChange: (value: string) => void;
  consentFilter: string;
  onConsentFilterChange: (value: string) => void;
  dateRange: DateRange | undefined;
  onDateRangeChange: (range: DateRange | undefined) => void;
  datePopoverOpen: boolean;
  onDatePopoverOpenChange: (open: boolean) => void;
  onApplyDatePreset: (daysBack: number) => void;
  onResetFilters: () => void;
}

export function DemoLeadsFilters({
  query,
  onQueryChange,
  followUpFilter,
  onFollowUpFilterChange,
  consentFilter,
  onConsentFilterChange,
  dateRange,
  onDateRangeChange,
  datePopoverOpen,
  onDatePopoverOpenChange,
  onApplyDatePreset,
  onResetFilters,
}: DemoLeadsFiltersProps) {
  const dateFilterLabel = dateRange?.from
    ? dateRange.to &&
      dateRange.to.toDateString() !== dateRange.from.toDateString()
      ? `${formatLeadDate(dateRange.from.toISOString())} – ${formatLeadDate(dateRange.to.toISOString())}`
      : formatLeadDate(dateRange.from.toISOString())
    : "Filter by Date";

  const hasActiveFilters = Boolean(
    query.trim() ||
      followUpFilter !== "ALL" ||
      consentFilter !== "ALL" ||
      dateRange?.from,
  );

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <SearchInput
          value={query}
          onChange={onQueryChange}
          placeholder="Search by mobile number..."
          className="relative sm:col-span-2 lg:col-span-2"
          inputClassName="h-9 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-8 text-xs text-slate-900 outline-none focus:border-indigo-500"
        />

        <Popover open={datePopoverOpen} onOpenChange={onDatePopoverOpenChange}>
          <div className="relative flex items-center">
            <PopoverTrigger
              className={`flex h-9 w-full items-center justify-between gap-2 rounded-xl border px-3 text-xs font-medium transition outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 ${
                dateRange?.from
                  ? "border-indigo-300 bg-indigo-50/50 pr-8 text-indigo-700"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <CalendarIcon className="size-3.5 shrink-0 opacity-70" />
                <span className="truncate">{dateFilterLabel}</span>
              </span>
            </PopoverTrigger>
            {dateRange?.from && (
              <button
                type="button"
                aria-label="Clear date filter"
                onClick={() => onDateRangeChange(undefined)}
                className="absolute right-2 rounded p-0.5 text-indigo-700 hover:bg-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <X className="size-3" />
              </button>
            )}
          </div>
          <PopoverContent align="start" initialFocus={false} className="w-auto gap-0 p-0">
            <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 px-3 py-2.5">
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => onApplyDatePreset(0)}
                className="rounded-lg border-slate-200 bg-slate-50/80 text-slate-700 hover:bg-slate-100"
              >
                Today
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => onApplyDatePreset(6)}
                className="rounded-lg border-slate-200 bg-slate-50/80 text-slate-700 hover:bg-slate-100"
              >
                Last 7 Days
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => onApplyDatePreset(29)}
                className="rounded-lg border-slate-200 bg-slate-50/80 text-slate-700 hover:bg-slate-100"
              >
                Last 30 Days
              </Button>
              {dateRange?.from && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    onDateRangeChange(undefined);
                    onDatePopoverOpenChange(false);
                  }}
                  className="ml-auto rounded-lg text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                >
                  Clear
                </Button>
              )}
            </div>
            {datePopoverOpen && (
              <Calendar
                mode="range"
                selected={dateRange}
                onSelect={(range) => onDateRangeChange(range)}
                numberOfMonths={1}
              />
            )}
          </PopoverContent>
        </Popover>

        <Select
          value={followUpFilter}
          onValueChange={(value) => value && onFollowUpFilterChange(value)}
        >
          <SelectTrigger
            aria-label="Filter by follow-up status"
            className="h-9 text-xs font-medium"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL" label="All Follow-up Statuses">
              All Follow-up Statuses
            </SelectItem>
            <SelectItem value="NEW" label="New">
              New
            </SelectItem>
            <SelectItem value="CONTACTED" label="Contacted">
              Contacted
            </SelectItem>
            <SelectItem value="INTERESTED" label="Interested">
              Interested
            </SelectItem>
            <SelectItem value="JOINED" label="Joined">
              Joined
            </SelectItem>
            <SelectItem value="NOT_INTERESTED" label="Not Interested">
              Not Interested
            </SelectItem>
          </SelectContent>
        </Select>

        <div className="flex items-center gap-2">
          <Select
            value={consentFilter}
            onValueChange={(value) => value && onConsentFilterChange(value)}
          >
            <SelectTrigger
              aria-label="Filter by contact consent"
              className="h-9 flex-1 text-xs font-medium"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL" label="All Consent">
                All Consent
              </SelectItem>
              <SelectItem value="GRANTED" label="Consent Granted">
                Consent Granted
              </SelectItem>
              <SelectItem value="NOT_GRANTED" label="No Consent">
                No Consent
              </SelectItem>
            </SelectContent>
          </Select>

          {hasActiveFilters && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onResetFilters}
              title="Reset all filters"
              className="h-9 shrink-0 rounded-xl px-2.5 text-xs text-slate-600"
            >
              <X className="size-3.5" />
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
