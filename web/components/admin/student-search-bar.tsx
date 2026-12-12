import { SearchInput } from "@/components/shared/inputs/search-input";
import type { StudentFilterCategory } from "./student-search-utils";

export interface StudentSearchBarProps {
  query: string;
  onQueryChange: (query: string) => void;
  studentType: StudentFilterCategory;
  onStudentTypeChange: (type: StudentFilterCategory) => void;
}

const CATEGORIES: StudentFilterCategory[] = ["ALL", "INTERNAL", "EXTERNAL"];

export function StudentSearchBar({
  query,
  onQueryChange,
  studentType,
  onStudentTypeChange,
}: StudentSearchBarProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <SearchInput
        value={query}
        onChange={onQueryChange}
        placeholder="Search name or student ID…"
      />

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {CATEGORIES.map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => onStudentTypeChange(type)}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              studentType === type
                ? "border-brand-blue bg-brand-blue text-white shadow-xs"
                : "border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:bg-blue-50 hover:text-brand-blue"
            }`}
          >
            {type === "ALL"
              ? "All students"
              : type === "INTERNAL"
                ? "Internal"
                : "External"}
          </button>
        ))}
      </div>
    </div>
  );
}
