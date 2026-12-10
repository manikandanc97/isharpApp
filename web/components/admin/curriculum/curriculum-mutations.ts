import type { Course } from "@/components/admin/admin-types";
import type {
  CurriculumChapter,
  CurriculumSubject,
} from "./curriculum-types";

export interface CurriculumStoragePayload {
  subjects: CurriculumSubject[];
  chapters: Record<string, CurriculumChapter[]>;
  selectedSubjectId: string | null;
}

export function loadLegacyCurriculumDraft(
  courseId: string,
): CurriculumStoragePayload | null {
  if (typeof window === "undefined") return null;
  try {
    const cached = localStorage.getItem(`isharp_curriculum_v2_${courseId}`);
    if (!cached) return null;
    const parsed = JSON.parse(cached) as Partial<CurriculumStoragePayload>;
    const hasSubjects = Array.isArray(parsed.subjects) && parsed.subjects.length > 0;
    const hasChapters =
      parsed.chapters &&
      typeof parsed.chapters === "object" &&
      Object.values(parsed.chapters).some(
        (list) => Array.isArray(list) && list.length > 0,
      );
    if (!hasSubjects && !hasChapters) return null;
    return {
      subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
      chapters:
        parsed.chapters && typeof parsed.chapters === "object"
          ? parsed.chapters
          : {},
      selectedSubjectId: parsed.selectedSubjectId ?? null,
    };
  } catch {
    return null;
  }
}

export function loadSelectedSubjectPreference(courseId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(`isharp_curriculum_prefs_${courseId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { selectedSubjectId?: unknown };
    return typeof parsed.selectedSubjectId === "string"
      ? parsed.selectedSubjectId
      : null;
  } catch {
    return null;
  }
}

export function saveSelectedSubjectPreference(
  courseId: string,
  selectedSubjectId: string,
): void {
  if (typeof window === "undefined" || !selectedSubjectId) return;
  try {
    localStorage.setItem(
      `isharp_curriculum_prefs_${courseId}`,
      JSON.stringify({ selectedSubjectId }),
    );
  } catch {
    // Ignore quota errors
  }
}

export function buildInitialSubjects(course: Course): CurriculumSubject[] {
  return [...course.courseSubjects]
    .sort((a, b) => (a.position ?? 9999) - (b.position ?? 9999))
    .map((cs, idx) => ({
      id: cs.subject.id,
      courseSubjectId: cs.id,
      code: cs.subject.code,
      name: cs.subject.name,
      description: cs.subject.description ?? null,
      position: cs.position ?? idx + 1,
      isActive: cs.isActive ?? true,
      chaptersCount: cs.chapters?.length ?? cs._count?.chapters ?? 0,
    }));
}

export function buildInitialChaptersMap(
  course: Course,
): Record<string, CurriculumChapter[]> {
  const initialMap: Record<string, CurriculumChapter[]> = {};
  course.courseSubjects.forEach((cs) => {
    const subjectId = cs.subject.id;
    const rawChapters = [...(cs.chapters || [])].sort(
      (a, b) => (a.position ?? 9999) - (b.position ?? 9999),
    );
    initialMap[subjectId] = rawChapters.map((ch, idx) => ({
      id: ch.id,
      title: ch.title,
      description: ch.description ?? null,
      position: ch.position ?? idx + 1,
      isActive: ch.isActive ?? true,
      courseSubjectId: cs.id,
      topics: [...(ch.topics || [])]
        .sort((a, b) => (a.position ?? 9999) - (b.position ?? 9999))
        .map((topic, topicIdx) => ({
          id: topic.id,
          title: topic.title,
          position: topic.position ?? topicIdx + 1,
          isCovered: topic.isCovered ?? true,
        })),
    }));
  });
  return initialMap;
}

export function syncSubjectChapterCounts(
  newChaptersMap: Record<string, CurriculumChapter[]>,
  currentSubjects: CurriculumSubject[],
): CurriculumSubject[] {
  return currentSubjects.map((sub) => ({
    ...sub,
    chaptersCount: (newChaptersMap[sub.id] || []).length,
  }));
}

export function reorderItemsWithPosition<
  T extends { id: string; position: number },
>(items: T[], itemId: string, direction: "up" | "down"): T[] {
  const index = items.findIndex((item) => item.id === itemId);
  if (index === -1) return items;
  const targetIndex = direction === "up" ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= items.length) return items;

  const next = [...items];
  const temp = next[index];
  next[index] = next[targetIndex];
  next[targetIndex] = temp;

  return next.map((item, idx) => ({ ...item, position: idx + 1 }));
}
