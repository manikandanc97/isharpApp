"use client";

import { useState } from "react";
import type { LanguageMode, StudentPortalData } from "./student-types";
import { StudentDppFilterBar } from "./tabs/student-dpp-filter-bar";
import { StudentDppList } from "./tabs/student-dpp-list";
import { CardLanguage } from "./tabs/student-dpp-question-card";
import { useStudentDppFilters } from "./tabs/use-student-dpp-filters";

export { StudentDppEmptyState } from "./tabs/student-dpp-empty-state";
export { StudentDppFilterBar } from "./tabs/student-dpp-filter-bar";
export { StudentDppList } from "./tabs/student-dpp-list";
export { StudentDppQuestionCard } from "./tabs/student-dpp-question-card";
export { useStudentDppFilters } from "./tabs/use-student-dpp-filters";

interface StudentDppTabProps {
  data: StudentPortalData;
  globalLanguage: LanguageMode;
  initialSubjectFilter?: string;
}

function readDppStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeDppStorage<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function StudentDppTab({
  data,
  globalLanguage,
  initialSubjectFilter,
}: StudentDppTabProps) {
  const {
    searchQuery,
    setSearchQuery,
    selectedSubject,
    setSelectedSubject,
    selectedDifficulty,
    setSelectedDifficulty,
    selectedType,
    setSelectedType,
    allSubjects,
    filteredQuestions,
    hasActiveFilters,
    resetFilters,
  } = useStudentDppFilters({
    questions: data.recentQuestions,
    courses: data.courses,
    initialSubjectFilter,
  });

  const studentStorageKey = data.student.profileId || data.student.studentId || "default";
  const practicedStorageKey = `isharp:dpp:practiced:${studentStorageKey}`;
  const bookmarkedStorageKey = `isharp:dpp:bookmarked:${studentStorageKey}`;
  const cardLangStorageKey = `isharp:dpp:card-lang:${studentStorageKey}`;

  // Persisted interactive states for student engagement
  const [practicedMap, setPracticedMap] = useState<Record<string, boolean>>(() =>
    readDppStorage<Record<string, boolean>>(practicedStorageKey, {}),
  );
  const [bookmarkedMap, setBookmarkedMap] = useState<Record<string, boolean>>(() =>
    readDppStorage<Record<string, boolean>>(bookmarkedStorageKey, {}),
  );
  const [cardLangMap, setCardLangMap] = useState<Record<string, CardLanguage>>(() =>
    readDppStorage<Record<string, CardLanguage>>(cardLangStorageKey, {}),
  );
  const [expandedSolutions, setExpandedSolutions] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const practicedCount = data.recentQuestions.filter((q) => practicedMap[q.id]).length;

  const togglePracticed = (id: string) => {
    setPracticedMap((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      writeDppStorage(practicedStorageKey, next);
      return next;
    });
  };

  const toggleBookmark = (id: string) => {
    setBookmarkedMap((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      writeDppStorage(bookmarkedStorageKey, next);
      return next;
    });
  };

  const toggleSolution = (id: string) => {
    setExpandedSolutions((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCardLangChange = (id: string, lang: CardLanguage) => {
    setCardLangMap((prev) => {
      const next = { ...prev, [id]: lang };
      writeDppStorage(cardLangStorageKey, next);
      return next;
    });
  };

  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Fallback
    }
  };

  return (
    <div className="space-y-6">
      <StudentDppFilterBar
        practicedCount={practicedCount}
        totalQuestions={data.recentQuestions.length}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedSubject={selectedSubject}
        onSubjectChange={setSelectedSubject}
        allSubjects={allSubjects}
        selectedDifficulty={selectedDifficulty}
        onDifficultyChange={setSelectedDifficulty}
        selectedType={selectedType}
        onTypeChange={setSelectedType}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={resetFilters}
      />

      <StudentDppList
        questions={filteredQuestions}
        totalCount={data.recentQuestions.length}
        globalLanguage={globalLanguage}
        practicedMap={practicedMap}
        bookmarkedMap={bookmarkedMap}
        expandedSolutions={expandedSolutions}
        cardLangMap={cardLangMap}
        copiedId={copiedId}
        onTogglePracticed={togglePracticed}
        onToggleBookmark={toggleBookmark}
        onToggleSolution={toggleSolution}
        onCardLangChange={handleCardLangChange}
        onCopyId={handleCopyId}
        onResetFilters={resetFilters}
      />
    </div>
  );
}
