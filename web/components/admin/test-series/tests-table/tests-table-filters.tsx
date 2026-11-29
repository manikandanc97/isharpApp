"use client";

import { SearchInput } from "@/components/shared/inputs/search-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { SubjectWithChapters } from "../types";

interface TestsTableFiltersProps {
  search: string;
  onSearchChange: (value: string) => void;
  subjectFilter: string;
  onSubjectFilterChange: (value: string) => void;
  statusFilter: string;
  onStatusFilterChange: (value: string) => void;
  uniqueSubjects: SubjectWithChapters[];
}

export function TestsTableFilters({
  search,
  onSearchChange,
  subjectFilter,
  onSubjectFilterChange,
  statusFilter,
  onStatusFilterChange,
  uniqueSubjects,
}: TestsTableFiltersProps) {
  return (
    <div className="flex flex-col gap-2 border-b border-slate-100 bg-slate-50/40 px-4 py-2.5 sm:flex-row sm:items-center">
      <SearchInput
        value={search}
        onChange={onSearchChange}
        placeholder="Search tests..."
        className="relative flex-1"
        inputClassName="h-8 w-full rounded-md border border-slate-200 bg-white pl-8 pr-7 text-xs outline-none focus:border-brand-blue"
      />

      <div className="flex items-center gap-1.5">
        <Select
          value={subjectFilter}
          onValueChange={(val) => val && onSubjectFilterChange(val)}
        >
          <SelectTrigger className="h-8 w-32 cursor-pointer bg-white text-xs">
            <SelectValue placeholder="Subject" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL" className="cursor-pointer">
              All Subjects
            </SelectItem>
            {uniqueSubjects.map((s) => (
              <SelectItem
                key={s.subjectCode}
                value={s.subjectCode}
                className="cursor-pointer"
              >
                {s.subjectName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={statusFilter}
          onValueChange={(val) => val && onStatusFilterChange(val)}
        >
          <SelectTrigger className="h-8 w-28 cursor-pointer bg-white text-xs">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL" className="cursor-pointer">
              All Status
            </SelectItem>
            <SelectItem value="ACTIVE" className="cursor-pointer">
              Active
            </SelectItem>
            <SelectItem value="INACTIVE" className="cursor-pointer">
              Inactive
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
