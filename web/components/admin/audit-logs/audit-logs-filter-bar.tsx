import { X } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SearchInput } from "@/components/shared/inputs/search-input";
import {
  ACTION_OPTIONS,
  DATE_PRESET_OPTIONS,
  MODULE_OPTIONS,
  type DateRangePreset,
} from "./audit-logs-types";

interface AuditLogsFilterBarProps {
  searchInput: string;
  onSearchChange: (value: string) => void;
  selectedModule: string;
  onModuleChange: (value: string) => void;
  selectedAction: string;
  onActionChange: (value: string) => void;
  datePreset: DateRangePreset;
  onDatePresetChange: (value: DateRangePreset) => void;
  customStartDate: string;
  onCustomStartDateChange: (value: string) => void;
  customEndDate: string;
  onCustomEndDateChange: (value: string) => void;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
}

export function AuditLogsFilterBar({
  searchInput,
  onSearchChange,
  selectedModule,
  onModuleChange,
  selectedAction,
  onActionChange,
  datePreset,
  onDatePresetChange,
  customStartDate,
  onCustomStartDateChange,
  customEndDate,
  onCustomEndDateChange,
  hasActiveFilters,
  onClearFilters,
}: AuditLogsFilterBarProps) {
  return (
    <div className="border-b border-slate-200 bg-surface-soft px-5 py-4 sm:px-6">
      <div className="flex flex-wrap items-center gap-2.5">
        <SearchInput
          value={searchInput}
          onChange={onSearchChange}
          placeholder="Search actor, activity, target..."
          ariaLabel="Search audit logs"
          className="relative min-w-[220px] flex-1 sm:max-w-xs"
          inputClassName="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-8 text-xs text-slate-800 outline-none transition focus:border-brand-blue"
        />

        <Select
          value={selectedModule}
          onValueChange={(value) => {
            if (value) onModuleChange(value);
          }}
        >
          <SelectTrigger
            aria-label="Filter by module"
            size="sm"
            className="h-9 w-auto min-w-[148px] rounded-lg border-slate-200 px-3 text-xs font-medium text-slate-700"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MODULE_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={selectedAction}
          onValueChange={(value) => {
            if (value) onActionChange(value);
          }}
        >
          <SelectTrigger
            aria-label="Filter by action"
            size="sm"
            className="h-9 w-auto min-w-[144px] rounded-lg border-slate-200 px-3 text-xs font-medium text-slate-700"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ACTION_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={datePreset}
          onValueChange={(value) => {
            if (value) onDatePresetChange(value as DateRangePreset);
          }}
        >
          <SelectTrigger
            aria-label="Filter by date range"
            size="sm"
            className="h-9 w-auto min-w-[132px] rounded-lg border-slate-200 px-3 text-xs font-medium text-slate-700"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DATE_PRESET_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="size-3.5" />
            <span>Clear filters</span>
          </button>
        )}
      </div>

      {datePreset === "CUSTOM" && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5 text-slate-600">
            <span>From:</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => onCustomStartDateChange(e.target.value)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 outline-none focus:border-brand-blue"
            />
          </label>
          <label className="flex items-center gap-1.5 text-slate-600">
            <span>To:</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => onCustomEndDateChange(e.target.value)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 outline-none focus:border-brand-blue"
            />
          </label>
        </div>
      )}
    </div>
  );
}
