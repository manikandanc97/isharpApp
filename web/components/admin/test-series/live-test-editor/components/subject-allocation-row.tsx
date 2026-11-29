import { ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SearchInput } from "@/components/shared/inputs/search-input";
import type {
  ExamPatternConfigResponse,
  SubjectAllocationItem,
} from "../../types";

interface SubjectAllocationRowProps {
  sub: SubjectAllocationItem;
  meta: ExamPatternConfigResponse["subjects"][number] | undefined;
  isExpanded: boolean;
  isLocked: boolean;
  chapterQuery: string;
  onToggleExpand: () => void;
  onChapterQueryChange: (value: string) => void;
  updateSub: (
    fn: (s: SubjectAllocationItem) => SubjectAllocationItem,
  ) => void;
}

export function SubjectAllocationRow({
  sub,
  meta,
  isExpanded,
  isLocked,
  chapterQuery,
  onToggleExpand,
  onChapterQueryChange,
  updateSub,
}: SubjectAllocationRowProps) {
  const chapters = meta?.chapters ?? [];
  const q = chapterQuery.toLowerCase();
  const filteredChapters = chapters.filter((c) =>
    c.title.toLowerCase().includes(q),
  );

  return (
    <div className="p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-xs font-bold text-slate-900">
          <Checkbox
            checked={sub.enabled}
            disabled={isLocked}
            onCheckedChange={(v) =>
              updateSub((prev) => ({
                ...prev,
                enabled: Boolean(v),
                questionCount: Boolean(v) ? prev.questionCount || 15 : 0,
              }))
            }
          />
          {sub.subjectName}
          <span className="font-normal text-[11px] text-slate-400">
            ({meta?.availableQuestions ?? 0} avail)
          </span>
        </label>

        {sub.enabled && (
          <div className="flex flex-wrap items-center gap-1.5">
            <Select
              value={sub.chapterMode}
              disabled={isLocked}
              onValueChange={(val) =>
                val &&
                updateSub((prev) => ({
                  ...prev,
                  chapterMode: val as "ALL" | "SELECTED",
                  chapterIds:
                    val === "ALL"
                      ? chapters.map((c) => c.id)
                      : prev.chapterIds,
                }))
              }
            >
              <SelectTrigger className="h-7 w-auto min-w-[152px] px-2.5 text-[11px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Chapters</SelectItem>
                <SelectItem value="SELECTED">Selected Chapters</SelectItem>
              </SelectContent>
            </Select>

            <Input
              type="number"
              min={0}
              max={meta?.availableQuestions ?? 500}
              value={sub.questionCount}
              disabled={isLocked}
              onChange={(e) =>
                updateSub((prev) => ({
                  ...prev,
                  questionCount: Math.max(
                    0,
                    parseInt(e.target.value || "0", 10),
                  ),
                }))
              }
              className="h-7 w-16 text-xs"
            />

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-[11px]"
              onClick={onToggleExpand}
            >
              {isExpanded ? (
                <ChevronDown className="mr-1 size-3" />
              ) : (
                <ChevronRight className="mr-1 size-3" />
              )}
              Chapters
            </Button>
          </div>
        )}
      </div>

      {sub.enabled && isExpanded && (
        <div className="mt-2.5 space-y-2 rounded-lg bg-slate-50 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SearchInput
              value={chapterQuery}
              onChange={onChapterQueryChange}
              placeholder="Search chapters..."
              ariaLabel="Search chapters"
              className="relative w-44"
              inputClassName="h-7 w-full rounded-md border border-slate-200 bg-white pl-7 pr-7 text-[11px] outline-none focus:border-brand-blue"
            />
            {!isLocked && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Select
                  value={sub.chapterAllocationMode}
                  onValueChange={(val) =>
                    val &&
                    updateSub((prev) => ({
                      ...prev,
                      chapterAllocationMode: val as "AUTOMATIC" | "MANUAL",
                    }))
                  }
                >
                  <SelectTrigger className="h-7 w-auto min-w-[148px] bg-white px-2.5 text-[11px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="AUTOMATIC">Auto Distribute</SelectItem>
                    <SelectItem value="MANUAL">Manual Counts</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-[10px]"
                  onClick={() =>
                    updateSub((prev) => ({
                      ...prev,
                      chapterMode: "SELECTED",
                      chapterIds: chapters.map((c) => c.id),
                    }))
                  }
                >
                  Select All
                </Button>
              </div>
            )}
          </div>

          <div className="max-h-44 space-y-1 overflow-y-auto">
            {filteredChapters.map((ch) => {
              const isChecked =
                sub.chapterMode === "ALL" || sub.chapterIds.includes(ch.id);
              const manualCount =
                sub.chapterAllocations.find((a) => a.chapterId === ch.id)
                  ?.count ?? 0;

              return (
                <div
                  key={ch.id}
                  className="flex items-center justify-between gap-2 rounded bg-white px-2 py-1 text-[11px]"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                    <Checkbox
                      checked={isChecked}
                      disabled={isLocked}
                      onCheckedChange={(v) => {
                        updateSub((prev) => {
                          const baseIds =
                            prev.chapterMode === "ALL"
                              ? chapters.map((c) => c.id)
                              : prev.chapterIds;
                          const nextIds = Boolean(v)
                            ? Array.from(new Set([...baseIds, ch.id]))
                            : baseIds.filter((id) => id !== ch.id);
                          return {
                            ...prev,
                            chapterMode: "SELECTED",
                            chapterIds: nextIds,
                            chapterAllocations: Boolean(v)
                              ? prev.chapterAllocations
                              : prev.chapterAllocations.filter(
                                  (a) => a.chapterId !== ch.id,
                                ),
                          };
                        });
                      }}
                    />
                    <span className="truncate">{ch.title}</span>
                  </label>
                  <span className="text-[10px] text-slate-400">
                    ({ch.availableQuestions})
                  </span>
                  {!isLocked &&
                    sub.chapterAllocationMode === "MANUAL" &&
                    isChecked && (
                      <Input
                        type="number"
                        min={0}
                        max={ch.availableQuestions}
                        value={manualCount}
                        onChange={(e) => {
                          const val = Math.max(
                            0,
                            parseInt(e.target.value || "0", 10),
                          );
                          updateSub((prev) => {
                            const others = prev.chapterAllocations.filter(
                              (a) => a.chapterId !== ch.id,
                            );
                            return {
                              ...prev,
                              chapterAllocations:
                                val > 0
                                  ? [...others, { chapterId: ch.id, count: val }]
                                  : others,
                            };
                          });
                        }}
                        className="h-6 w-12 text-[11px]"
                      />
                    )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
