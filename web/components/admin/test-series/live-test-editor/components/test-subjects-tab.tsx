"use client";

import { Badge } from "@/components/ui/badge";
import type {
  ExamPatternConfigResponse,
  SubjectAllocationItem,
} from "../../types";
import type { EditorFormState } from "../test-editor.types";
import { SubjectAllocationRow } from "./subject-allocation-row";

interface TestSubjectsTabProps {
  form: EditorFormState;
  examConfig: ExamPatternConfigResponse;
  hasAttempts: boolean;
  subjectAllocationTotal: number;
  allocationErrors: string[];
  expandedSubjects: Record<string, boolean>;
  setExpandedSubjects: React.Dispatch<
    React.SetStateAction<Record<string, boolean>>
  >;
  chapterSearch: Record<string, string>;
  setChapterSearch: React.Dispatch<
    React.SetStateAction<Record<string, string>>
  >;
  updateForm: (updater: (prev: EditorFormState) => EditorFormState) => void;
}

export function TestSubjectsTab({
  form,
  examConfig,
  hasAttempts,
  subjectAllocationTotal,
  allocationErrors,
  expandedSubjects,
  setExpandedSubjects,
  chapterSearch,
  setChapterSearch,
  updateForm,
}: TestSubjectsTabProps) {
  const isLocked = form.examPatternMode === "DEFAULT_NEET" || hasAttempts;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-500">
          {form.examPatternMode === "DEFAULT_NEET"
            ? "Managed by Default NEET Pattern. Disable toggle in Test Details to customize."
            : "Enable subjects and configure chapter allocations."}
        </span>
        <Badge variant="outline">Total: {subjectAllocationTotal} Qs</Badge>
      </div>

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
        {form.subjectAllocations.map((sub) => {
          const meta = examConfig.subjects.find(
            (m) => m.courseSubjectId === sub.courseSubjectId,
          );
          const isExpanded = Boolean(expandedSubjects[sub.courseSubjectId]);

          return (
            <SubjectAllocationRow
              key={sub.courseSubjectId}
              sub={sub}
              meta={meta}
              isExpanded={isExpanded}
              isLocked={isLocked}
              chapterQuery={chapterSearch[sub.courseSubjectId] ?? ""}
              onToggleExpand={() =>
                setExpandedSubjects((prev) => ({
                  ...prev,
                  [sub.courseSubjectId]: !isExpanded,
                }))
              }
              onChapterQueryChange={(value) =>
                setChapterSearch((prev) => ({
                  ...prev,
                  [sub.courseSubjectId]: value,
                }))
              }
              updateSub={(fn: (s: SubjectAllocationItem) => SubjectAllocationItem) =>
                updateForm((p) => ({
                  ...p,
                  subjectAllocations: p.subjectAllocations.map((item) =>
                    item.courseSubjectId === sub.courseSubjectId
                      ? fn(item)
                      : item,
                  ),
                }))
              }
            />
          );
        })}
      </div>

      {allocationErrors.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
          {allocationErrors.map((err, i) => (
            <div key={i}>• {err}</div>
          ))}
        </div>
      )}
    </div>
  );
}
