"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/components/admin/admin-api";
import type { Course } from "@/components/admin/admin-types";
import type {
  ChapterFormData,
  CurriculumChapter,
  SubjectFormData,
  TopicFormData,
} from "./curriculum-types";
import {
  buildInitialChaptersMap,
  buildInitialSubjects,
  loadLegacyCurriculumDraft,
  loadSelectedSubjectPreference,
  reorderItemsWithPosition,
  saveSelectedSubjectPreference,
  type CurriculumStoragePayload,
} from "./curriculum-mutations";

export function useCurriculum(
  course: Course,
  onRefresh?: () => Promise<void> | void,
) {
  const subjects = useMemo(() => buildInitialSubjects(course), [course]);
  const chaptersBySubject = useMemo(
    () => buildInitialChaptersMap(course),
    [course],
  );

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    () =>
      loadSelectedSubjectPreference(course.id) ||
      course.courseSubjects[0]?.subject.id ||
      "",
  );
  const [mutating, setMutating] = useState(false);
  const mutatingRef = useRef(false);

  const [legacyDraft] = useState<CurriculumStoragePayload | null>(() =>
    loadLegacyCurriculumDraft(course.id),
  );
  const [legacyDismissed, setLegacyDismissed] = useState(false);

  const validSelectedSubjectId =
    subjects.length > 0 && !subjects.some((s) => s.id === selectedSubjectId)
      ? subjects[0].id
      : selectedSubjectId;

  useEffect(() => {
    if (validSelectedSubjectId) {
      saveSelectedSubjectPreference(course.id, validSelectedSubjectId);
    }
  }, [course.id, validSelectedSubjectId]);

  const selectedSubject = useMemo(
    () =>
      subjects.find((s) => s.id === validSelectedSubjectId) ||
      subjects[0] ||
      null,
    [subjects, validSelectedSubjectId],
  );

  const activeChapters = useMemo(() => {
    if (!selectedSubject) return [];
    return chaptersBySubject[selectedSubject.id] || [];
  }, [selectedSubject, chaptersBySubject]);

  const runMutation = useCallback(
    async <T>(work: () => Promise<T>): Promise<T> => {
      if (mutatingRef.current) {
        throw new Error("Another curriculum update is already in progress.");
      }
      mutatingRef.current = true;
      setMutating(true);
      try {
        const result = await work();
        await onRefresh?.();
        return result;
      } finally {
        mutatingRef.current = false;
        setMutating(false);
      }
    },
    [onRefresh],
  );

  const addSubject = useCallback(
    async (data: SubjectFormData) => {
      return runMutation(async () => {
        const created = await api<{
          id: string;
          subject: { id: string };
        }>(`courses/${course.id}/subjects`, {
          method: "POST",
          body: JSON.stringify({
            code: data.code.trim().toUpperCase(),
            name: data.name.trim(),
            description: data.description?.trim() || null,
            isActive: data.isActive ?? true,
          }),
        });
        setSelectedSubjectId(created.subject.id);
        return created;
      });
    },
    [course.id, runMutation],
  );

  const editSubject = useCallback(
    async (subjectId: string, data: Partial<SubjectFormData>) => {
      const target = subjects.find((s) => s.id === subjectId);
      if (!target) throw new Error("Subject not found");
      return runMutation(async () => {
        if (data.name !== undefined || data.description !== undefined) {
          await api(`subjects/${subjectId}`, {
            method: "PATCH",
            body: JSON.stringify({
              ...(data.name !== undefined ? { name: data.name.trim() } : {}),
              ...(data.description !== undefined
                ? { description: data.description.trim() || null }
                : {}),
            }),
          });
        }
        if (data.isActive !== undefined && data.isActive !== target.isActive) {
          await api(`course-subjects/${target.courseSubjectId}`, {
            method: "PATCH",
            body: JSON.stringify({ isActive: data.isActive }),
          });
        }
      });
    },
    [runMutation, subjects],
  );

  const reorderSubject = useCallback(
    async (subjectId: string, direction: "up" | "down") => {
      const next = reorderItemsWithPosition(subjects, subjectId, direction);
      if (next === subjects) return;
      return runMutation(async () => {
        await api(`courses/${course.id}/subjects/reorder`, {
          method: "PATCH",
          body: JSON.stringify({
            orderedIds: next.map((item) => item.courseSubjectId),
          }),
        });
      });
    },
    [course.id, runMutation, subjects],
  );

  const deleteSubject = useCallback(
    async (subjectId: string) => {
      const target = subjects.find((s) => s.id === subjectId);
      if (!target) throw new Error("Subject not found");
      return runMutation(async () => {
        await api(`course-subjects/${target.courseSubjectId}`, {
          method: "DELETE",
        });
      });
    },
    [runMutation, subjects],
  );

  const findChapterById = useCallback(
    (chapterId: string): CurriculumChapter | null => {
      for (const list of Object.values(chaptersBySubject)) {
        const match = list.find((c) => c.id === chapterId);
        if (match) return match;
      }
      return null;
    },
    [chaptersBySubject],
  );

  const addChapter = useCallback(
    async (subjectId: string, data: ChapterFormData) => {
      const targetSubject = subjects.find((s) => s.id === subjectId);
      if (!targetSubject) throw new Error("Subject not found");
      return runMutation(async () => {
        return api(`course-subjects/${targetSubject.courseSubjectId}/chapters`, {
          method: "POST",
          body: JSON.stringify({
            title: data.title.trim(),
            description: data.description?.trim() || null,
            isActive: data.isActive ?? true,
          }),
        });
      });
    },
    [runMutation, subjects],
  );

  const editChapter = useCallback(
    async (chapterId: string, data: Partial<ChapterFormData>) => {
      return runMutation(async () => {
        await api(`chapters/${chapterId}`, {
          method: "PATCH",
          body: JSON.stringify({
            ...(data.title !== undefined ? { title: data.title.trim() } : {}),
            ...(data.description !== undefined
              ? { description: data.description.trim() || null }
              : {}),
            ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
          }),
        });
      });
    },
    [runMutation],
  );

  const toggleChapterActive = useCallback(
    async (chapterId: string) => {
      const target = findChapterById(chapterId);
      if (!target) throw new Error("Chapter not found");
      return runMutation(async () => {
        await api(`chapters/${chapterId}`, {
          method: "PATCH",
          body: JSON.stringify({ isActive: !target.isActive }),
        });
      });
    },
    [findChapterById, runMutation],
  );

  const reorderChapter = useCallback(
    async (chapterId: string, direction: "up" | "down") => {
      let courseSubjectId = "";
      let reordered: CurriculumChapter[] | null = null;
      for (const list of Object.values(chaptersBySubject)) {
        if (list.some((ch) => ch.id === chapterId)) {
          const next = reorderItemsWithPosition(list, chapterId, direction);
          if (next === list) return;
          reordered = next;
          courseSubjectId = list[0]?.courseSubjectId || "";
          break;
        }
      }
      if (!reordered || !courseSubjectId) return;
      return runMutation(async () => {
        await api(`course-subjects/${courseSubjectId}/chapters/reorder`, {
          method: "PATCH",
          body: JSON.stringify({
            orderedIds: reordered.map((ch) => ch.id),
          }),
        });
      });
    },
    [chaptersBySubject, runMutation],
  );

  const deleteChapter = useCallback(
    async (chapterId: string) => {
      return runMutation(async () => {
        await api(`chapters/${chapterId}`, { method: "DELETE" });
      });
    },
    [runMutation],
  );

  const addTopic = useCallback(
    async (chapterId: string, data: TopicFormData) => {
      return runMutation(async () => {
        return api(`chapters/${chapterId}/topics`, {
          method: "POST",
          body: JSON.stringify({
            title: data.title.trim(),
            isCovered: data.isCovered ?? true,
          }),
        });
      });
    },
    [runMutation],
  );

  const editTopic = useCallback(
    async (
      _chapterId: string,
      topicId: string,
      data: Partial<TopicFormData>,
    ) => {
      return runMutation(async () => {
        return api(`topics/${topicId}`, {
          method: "PATCH",
          body: JSON.stringify({
            ...(data.title !== undefined ? { title: data.title.trim() } : {}),
            ...(data.isCovered !== undefined
              ? { isCovered: data.isCovered }
              : {}),
          }),
        });
      });
    },
    [runMutation],
  );

  const deleteTopic = useCallback(
    async (_chapterId: string, topicId: string) => {
      return runMutation(async () => {
        await api(`topics/${topicId}`, { method: "DELETE" });
      });
    },
    [runMutation],
  );

  const reorderTopic = useCallback(
    async (chapterId: string, topicId: string, direction: "up" | "down") => {
      const targetChapter = findChapterById(chapterId);
      if (!targetChapter) return;
      const reordered = reorderItemsWithPosition(
        targetChapter.topics,
        topicId,
        direction,
      );
      if (reordered === targetChapter.topics) return;
      return runMutation(async () => {
        await api(`chapters/${chapterId}/topics/reorder`, {
          method: "PATCH",
          body: JSON.stringify({
            orderedIds: reordered.map((topic) => topic.id),
          }),
        });
      });
    },
    [findChapterById, runMutation],
  );

  const exportLegacyDraft = useCallback(() => {
    if (!legacyDraft || typeof window === "undefined") return;
    const blob = new Blob([JSON.stringify(legacyDraft, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `isharp-legacy-curriculum-${course.code.toLowerCase()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }, [course.code, legacyDraft]);

  const totalChaptersAcrossAllSubjects = useMemo(
    () =>
      Object.values(chaptersBySubject).reduce(
        (sum, list) => sum + list.length,
        0,
      ),
    [chaptersBySubject],
  );

  return {
    subjects,
    selectedSubject,
    selectedSubjectId: validSelectedSubjectId,
    setSelectedSubjectId,
    activeChapters,
    totalChaptersAcrossAllSubjects,
    mutating,
    hasLegacyDraft: Boolean(legacyDraft) && !legacyDismissed,
    exportLegacyDraft,
    dismissLegacyNotice: () => setLegacyDismissed(true),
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
  };
}
