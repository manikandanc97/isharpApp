"use client";

import { useState } from "react";
import {
  AlertCircle,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  Download,
} from "lucide-react";
import type { Course } from "@/components/admin/admin-types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCurriculum } from "./use-curriculum";
import { SubjectPanel } from "./subject-panel";
import { ChapterTable } from "./chapter-table";

interface CurriculumWorkspaceProps {
  course: Course;
  allCourses?: Course[];
  onSelectCourse?: (courseId: string) => void;
  onRefresh?: () => Promise<void>;
  academicYear?: string;
}

export function CurriculumWorkspace({
  course,
  allCourses,
  onSelectCourse,
  onRefresh,
}: CurriculumWorkspaceProps) {
  const [notice, setNotice] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const triggerNotice = (msg: string) => {
    setErrorMsg("");
    setNotice(msg);
    setTimeout(() => setNotice(""), 3500);
  };

  const triggerError = (err: unknown) => {
    setNotice("");
    setErrorMsg(
      err instanceof Error ? err.message : "Failed to update curriculum.",
    );
  };

  const {
    subjects,
    selectedSubject,
    selectedSubjectId,
    setSelectedSubjectId,
    activeChapters,
    totalChaptersAcrossAllSubjects,
    hasLegacyDraft,
    exportLegacyDraft,
    dismissLegacyNotice,
    addSubject,
    editSubject,
    reorderSubject,
    deleteSubject,
    addChapter,
    editChapter,
    toggleChapterActive,
    reorderChapter,
    deleteChapter,
    addTopic,
    editTopic,
    deleteTopic,
    reorderTopic,
  } = useCurriculum(course, onRefresh);

  return (
    <div className="space-y-6">
      {/* Notice Banner */}
      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 shadow-2xs">
          <CheckCircle2 className="size-4 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800 shadow-2xs"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg("")}
            className="text-rose-700 hover:text-rose-900 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {hasLegacyDraft && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 shadow-2xs">
          <span>
            Legacy browser-only curriculum draft detected in localStorage. Database records are now authoritative; export your old draft if needed.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportLegacyDraft}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              <Download className="size-3.5" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={dismissLegacyNotice}
              className="text-xs font-semibold text-amber-800 hover:text-amber-950 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Top Breadcrumb & Header Bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-indigo-700">
            <BookOpenCheck className="size-3.5" />
            Academic Curriculum & Chapter Management
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-indigo-700 border border-indigo-100">
              {course.code}
            </span>
            {allCourses && allCourses.length > 1 ? (
              <Select
                value={course.id}
                onValueChange={(value) => value && onSelectCourse?.(value)}
              >
                <SelectTrigger className="h-auto w-auto min-w-48 border-0 bg-transparent px-0 py-0 text-xl font-bold tracking-tight shadow-none hover:text-indigo-700 focus:ring-0 sm:text-2xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {allCourses.map((c) => (
                    <SelectItem key={c.id} value={c.id} label={c.title}>
                      {c.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                {course.title}
              </h1>
            )}
          </div>
          <p className="max-w-3xl text-xs text-slate-500 sm:text-[13px] leading-relaxed">
            {course.description || "I-Sharp Academy NEET Coaching Curriculum & Syllabus Management"}
          </p>
        </div>
      </div>

      {/* Curriculum Coverage Summary Cards */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4.5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
            <span>Total Chapters</span>
            <BookOpen className="size-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{totalChaptersAcrossAllSubjects}</p>
          <p className="mt-0.5 text-3xs text-slate-500">
            Across {subjects.length} mapped disciplines
          </p>
        </div>

        {subjects.slice(0, 3).map((sub) => {
          const tone =
            sub.code === "PHYSICS"
              ? "text-blue-700 bg-blue-50"
              : sub.code === "CHEMISTRY"
              ? "text-emerald-700 bg-emerald-50"
              : "text-rose-700 bg-rose-50";

          const barColor =
            sub.code === "PHYSICS"
              ? "bg-blue-600"
              : sub.code === "CHEMISTRY"
              ? "bg-emerald-600"
              : "bg-rose-600";

          return (
            <div
              key={sub.id}
              onClick={() => setSelectedSubjectId(sub.id)}
              className="rounded-2xl border border-slate-200 bg-white p-4.5 shadow-2xs cursor-pointer hover:border-indigo-300 transition"
            >
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
                <span className="truncate">{sub.name} Coverage</span>
                <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${tone}`}>
                  {sub.chaptersCount} Ch
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">100%</p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full rounded-full ${barColor}`} style={{ width: "100%" }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Mobile Subject Dropdown Selector (Only visible on small mobile screens < 768px) */}
      <div className="lg:hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <label className="text-3xs font-bold uppercase tracking-wider text-slate-500 block mb-1.5">
          Select Subject to Manage:
        </label>
        <div>
          <Select
            value={selectedSubjectId}
            onValueChange={(value) => value && setSelectedSubjectId(value)}
          >
            <SelectTrigger className="h-10 text-xs font-bold">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {subjects.map((sub) => {
                const label = `${sub.name} (${sub.code}) – ${sub.chaptersCount} Chapters`;
                return (
                  <SelectItem key={sub.id} value={sub.id} label={label}>
                    {label}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* 
        SPLIT-PANEL LAYOUT:
        - LEFT PANEL: 70% width (Chapter Management, visually dominant)
        - RIGHT PANEL: 30% width (Curriculum / Subject Management)
        IMPORTANT: Left 70%, Right 30%. Never reversed.
      */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-10 items-start">
        {/* LEFT PANEL: 70% width (lg:col-span-7) */}
        <div className="lg:col-span-7 order-1 min-w-0">
          <ChapterTable
            subject={selectedSubject}
            chapters={activeChapters}
            onAddChapter={async (subId, data) => {
              await addChapter(subId, data);
              triggerNotice(`Chapter "${data.title}" added to ${selectedSubject?.name}`);
            }}
            onEditChapter={async (chId, data) => {
              await editChapter(chId, data);
              triggerNotice("Chapter details updated");
            }}
            onToggleActive={async (chId) => {
              try {
                await toggleChapterActive(chId);
                triggerNotice("Chapter status updated");
              } catch (err) {
                triggerError(err);
              }
            }}
            onReorder={async (chId, dir) => {
              try {
                await reorderChapter(chId, dir);
              } catch (err) {
                triggerError(err);
              }
            }}
            onDeleteChapter={async (chId) => {
              try {
                await deleteChapter(chId);
                triggerNotice("Chapter removed from curriculum");
              } catch (err) {
                triggerError(err);
              }
            }}
            onAddTopic={async (chId, data) => {
              try {
                await addTopic(chId, data);
                triggerNotice(`Topic "${data.title}" added`);
              } catch (err) {
                triggerError(err);
                throw err;
              }
            }}
            onEditTopic={async (chId, topicId, data) => {
              try {
                await editTopic(chId, topicId, data);
                triggerNotice("Topic updated");
              } catch (err) {
                triggerError(err);
                throw err;
              }
            }}
            onDeleteTopic={async (chId, topicId) => {
              try {
                await deleteTopic(chId, topicId);
                triggerNotice("Topic deleted");
              } catch (err) {
                triggerError(err);
                throw err;
              }
            }}
            onReorderTopic={async (chId, topicId, dir) => {
              try {
                await reorderTopic(chId, topicId, dir);
              } catch (err) {
                triggerError(err);
                throw err;
              }
            }}
          />
        </div>

        {/* RIGHT PANEL: 30% width (lg:col-span-3) - Sticky on desktop while scrolling chapters */}
        <div className="lg:col-span-3 order-2 min-w-0 lg:sticky lg:top-[calc(var(--layout-app-header-height,4rem)+1.25rem)] lg:self-start">
          <SubjectPanel
            subjects={subjects}
            selectedSubjectId={selectedSubjectId}
            onSelectSubject={setSelectedSubjectId}
            onAddSubject={async (data) => {
              await addSubject(data);
              triggerNotice(`Subject "${data.name}" successfully created`);
            }}
            onEditSubject={async (subId, data) => {
              await editSubject(subId, data);
              triggerNotice("Subject details updated");
            }}
            onReorder={async (subId, dir) => {
              try {
                await reorderSubject(subId, dir);
              } catch (err) {
                triggerError(err);
              }
            }}
            onDeleteSubject={async (subId) => {
              try {
                await deleteSubject(subId);
                triggerNotice("Subject removed from curriculum");
              } catch (err) {
                triggerError(err);
              }
            }}
          />
        </div>
      </div>
    </div>
  );
}
