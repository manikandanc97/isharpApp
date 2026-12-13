"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  readUiPreference,
  writeUiPreference,
} from "@/lib/browser-storage-allowlist";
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

interface DppStatesPayload {
  practicedIds?: string[];
  bookmarkedIds?: string[];
  states?: Record<string, { isPracticed?: boolean; isBookmarked?: boolean }>;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readLegacyDppMap(key: string): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const out: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (v === true && UUID_REGEX.test(k)) {
        out[k] = true;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function removeLegacyKeyIfPresent(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage access errors
  }
}

function buildLegacyEntriesForStudent(identifiers: string[]): {
  entries: Array<{ questionId: string; isPracticed?: boolean; isBookmarked?: boolean }>;
  keysToClean: string[];
} {
  if (typeof window === "undefined") {
    return { entries: [], keysToClean: [] };
  }

  const merged = new Map<string, { isPracticed?: boolean; isBookmarked?: boolean }>();
  const keysToClean: string[] = [];

  for (const id of Array.from(new Set(identifiers.filter(Boolean)))) {
    const practicedKey = `isharp:dpp:practiced:${id}`;
    const bookmarkedKey = `isharp:dpp:bookmarked:${id}`;

    if (window.localStorage.getItem(practicedKey) !== null) {
      keysToClean.push(practicedKey);
      for (const qId of Object.keys(readLegacyDppMap(practicedKey))) {
        const prev = merged.get(qId) ?? {};
        merged.set(qId, { ...prev, isPracticed: true });
      }
    }

    if (window.localStorage.getItem(bookmarkedKey) !== null) {
      keysToClean.push(bookmarkedKey);
      for (const qId of Object.keys(readLegacyDppMap(bookmarkedKey))) {
        const prev = merged.get(qId) ?? {};
        merged.set(qId, { ...prev, isBookmarked: true });
      }
    }
  }

  const entries = Array.from(merged.entries()).map(([questionId, flags]) => ({
    questionId,
    ...flags,
  }));

  return { entries, keysToClean };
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
  const cardLangStorageKey = `isharp:dpp:card-lang:${studentStorageKey}`;

  // Authoritative practice/bookmark state lives in PostgreSQL, hydrated via batched API.
  const [practicedMap, setPracticedMap] = useState<Record<string, boolean>>({});
  const [bookmarkedMap, setBookmarkedMap] = useState<Record<string, boolean>>({});
  const [syncError, setSyncError] = useState<string | null>(null);
  const [cardLangMap, setCardLangMap] = useState<Record<string, CardLanguage>>(() =>
    readUiPreference<Record<string, CardLanguage>>(cardLangStorageKey, {}),
  );
  const [expandedSolutions, setExpandedSolutions] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const mutationSeqRef = useRef<Record<string, number>>({});
  const lastSyncedKeyRef = useRef<string | null>(null);
  const inFlightSyncRef = useRef<{
    key: string;
    promise: Promise<void>;
  } | null>(null);

  const questionIds = useMemo(
    () => data.recentQuestions.map((q) => q.id),
    [data.recentQuestions],
  );
  const questionIdsKey = useMemo(() => questionIds.join(","), [questionIds]);
  const syncKey = `${data.student.profileId}:${data.student.studentId}:${questionIdsKey}`;

  useEffect(() => {
    if (lastSyncedKeyRef.current === syncKey) return;
    let active = true;

    const applyPayload = (payload: DppStatesPayload) => {
      if (!active) return;
      const nextPracticed: Record<string, boolean> = {};
      const nextBookmarked: Record<string, boolean> = {};
      for (const id of payload.practicedIds ?? []) {
        nextPracticed[id] = true;
      }
      for (const id of payload.bookmarkedIds ?? []) {
        nextBookmarked[id] = true;
      }
      setPracticedMap(nextPracticed);
      setBookmarkedMap(nextBookmarked);
    };

    if (inFlightSyncRef.current?.key === syncKey) {
      void inFlightSyncRef.current.promise;
      return () => {
        active = false;
      };
    }

    const syncFromServer = async () => {
      try {
        const legacy = buildLegacyEntriesForStudent([
          data.student.profileId,
          data.student.studentId,
        ]);

        if (legacy.entries.length > 0) {
          const CHUNK_SIZE = 200;
          let allSucceeded = true;
          let latestPayload: DppStatesPayload | null = null;

          for (let i = 0; i < legacy.entries.length; i += CHUNK_SIZE) {
            const chunk = legacy.entries.slice(i, i + CHUNK_SIZE);
            const reconcileRes = await fetch("/api/student/dpp/reconcile", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ entries: chunk }),
              cache: "no-store",
            });
            if (!reconcileRes.ok) {
              allSucceeded = false;
              break;
            }
            latestPayload = (await reconcileRes.json()) as DppStatesPayload;
          }

          if (allSucceeded && latestPayload) {
            applyPayload(latestPayload);
            lastSyncedKeyRef.current = syncKey;
            for (const key of legacy.keysToClean) {
              removeLegacyKeyIfPresent(key);
            }
            return;
          }
        } else if (legacy.keysToClean.length > 0) {
          for (const key of legacy.keysToClean) {
            removeLegacyKeyIfPresent(key);
          }
        }

        const CHUNK_SIZE = 100;
        const chunks: string[][] = [];
        for (let i = 0; i < questionIds.length; i += CHUNK_SIZE) {
          chunks.push(questionIds.slice(i, i + CHUNK_SIZE));
        }

        const requests =
          chunks.length > 0
            ? chunks.map((chunk) =>
                fetch(
                  `/api/student/dpp/states?questionIds=${encodeURIComponent(chunk.join(","))}`,
                  { cache: "no-store" },
                ),
              )
            : [fetch("/api/student/dpp/states", { cache: "no-store" })];

        const responses = await Promise.all(requests);
        const payloads: DppStatesPayload[] = [];
        for (const res of responses) {
          if (res.ok) {
            payloads.push((await res.json()) as DppStatesPayload);
          }
        }

        if (payloads.length === responses.length) {
          const mergedPracticed: string[] = [];
          const mergedBookmarked: string[] = [];
          for (const p of payloads) {
            if (p.practicedIds) mergedPracticed.push(...p.practicedIds);
            if (p.bookmarkedIds) mergedBookmarked.push(...p.bookmarkedIds);
          }
          applyPayload({
            practicedIds: mergedPracticed,
            bookmarkedIds: mergedBookmarked,
          });
          lastSyncedKeyRef.current = syncKey;
        }
      } catch {
        // Non-blocking: UI remains usable and retries on next interaction
      }
    };

    const syncPromise = syncFromServer().finally(() => {
      if (inFlightSyncRef.current?.promise === syncPromise) {
        inFlightSyncRef.current = null;
      }
    });
    inFlightSyncRef.current = { key: syncKey, promise: syncPromise };

    return () => {
      active = false;
    };
  }, [data.student.profileId, data.student.studentId, questionIds, syncKey]);

  const practicedCount = data.recentQuestions.filter((q) => practicedMap[q.id]).length;

  const togglePracticed = async (id: string) => {
    const seqKey = `practiced:${id}`;
    const seq = (mutationSeqRef.current[seqKey] ?? 0) + 1;
    mutationSeqRef.current[seqKey] = seq;
    const prevValue = Boolean(practicedMap[id]);
    const nextValue = !prevValue;
    setSyncError(null);
    setPracticedMap((prev) => ({ ...prev, [id]: nextValue }));

    try {
      const res = await fetch(`/api/student/dpp/states/${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPracticed: nextValue }),
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error("Failed to save practiced status.");
      }
    } catch {
      if (mutationSeqRef.current[seqKey] === seq) {
        setPracticedMap((prev) => ({ ...prev, [id]: prevValue }));
        setSyncError("Could not save practice progress. Please try again.");
      }
    }
  };

  const toggleBookmark = async (id: string) => {
    const seqKey = `bookmarked:${id}`;
    const seq = (mutationSeqRef.current[seqKey] ?? 0) + 1;
    mutationSeqRef.current[seqKey] = seq;
    const prevValue = Boolean(bookmarkedMap[id]);
    const nextValue = !prevValue;
    setSyncError(null);
    setBookmarkedMap((prev) => ({ ...prev, [id]: nextValue }));

    try {
      const res = await fetch(`/api/student/dpp/states/${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isBookmarked: nextValue }),
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error("Failed to save bookmark.");
      }
    } catch {
      if (mutationSeqRef.current[seqKey] === seq) {
        setBookmarkedMap((prev) => ({ ...prev, [id]: prevValue }));
        setSyncError("Could not save bookmark. Please try again.");
      }
    }
  };

  const toggleSolution = (id: string) => {
    setExpandedSolutions((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCardLangChange = (id: string, lang: CardLanguage) => {
    setCardLangMap((prev) => {
      const next = { ...prev, [id]: lang };
      writeUiPreference(cardLangStorageKey, next);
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
      {syncError ? (
        <div
          role="alert"
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-800"
        >
          {syncError}
        </div>
      ) : null}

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
