import type { AuthenticatedSession } from "@/lib/auth-session";

export type TabId = "overview" | "dpp" | "mocks" | "subjects" | "analytics";
export type LanguageMode = "bilingual" | "en" | "ta";

export type StudentPortalData = {
  session: AuthenticatedSession;
  student: {
    profileId: string;
    displayName: string;
    email: string | null;
    studentId: string;
    category: "INTERNAL" | "EXTERNAL";
    paymentStatus: "NOT_REQUIRED" | "PENDING" | "PAID" | "EXPIRED" | "CANCELLED";
    paidAccessUntil: string | null;
  };
  summary: {
    activeCourses: number;
    activeSubjects: number;
    activeChapters: number;
    activeQuestions: number;
    publishedMocks: number;
  };
  courses: Array<{
    id: string;
    code: string;
    title: string;
    description: string | null;
    subjects: Array<{
      id: string;
      code: string;
      name: string;
      description: string | null;
      chapterCount: number;
      questionCount: number;
    }>;
  }>;
  mockTests: Array<{
    id: string;
    code: string;
    title: string;
    description: string | null;
    durationMinutes: number;
    totalMarks: number;
    hasNegativeMarking?: boolean;
    correctMarks?: number;
    negativeMarks?: number;
    instructionsEn: string | null;
    instructionsTa: string | null;
    scheduledAt: string | null;
    availableUntil: string | null;
    questionCount: number;
    testType?: string;
    seriesId?: string | null;
    seriesTitle?: string | null;
    categoryId?: string | null;
    categoryName?: string;
    subjects?: Array<{ code: string; name: string; questionCount: number }>;
    attemptCount?: number;
    maxAttempts?: number;
    activeAttemptId?: string | null;
    availabilityStatus?: "LIVE" | "UPCOMING" | "EXPIRED" | "COMPLETED" | "RESUMABLE";
    latestResult?: {
      score: number;
      maxMarks: number;
      percentage: number;
      accuracy: number;
    } | null;
  }>;
  testSeries?: Array<{
    id: string;
    title: string;
    slug: string;
    description: string | null;
    categoryId: string;
    categoryName: string;
    academicYear: string;
    coverImageUrl: string | null;
    course: { id: string; title: string; code: string } | null;
    tests: Array<Record<string, unknown>>;
  }>;
  assessmentTests?: Array<Record<string, unknown>>;
  recentQuestions: Array<{
    id: string;
    externalId: string;
    type: "SINGLE_CORRECT" | "MULTIPLE_CORRECT" | "NUMERICAL";
    language: "ENGLISH" | "TAMIL" | "BILINGUAL";
    difficulty: "EASY" | "MEDIUM" | "HARD";
    textEn: string | null;
    textTa: string | null;
    questionImageUrl: string | null;
    updatedAt: string;
    chapter: { id: string; title: string } | null;
    course: { id: string; code: string; title: string };
    subject: { id: string; code: string; name: string };
  }>;
  analytics?: {
    totalAttempts: number;
    releasedResultsCount: number;
    withheldResultsCount: number;
    averageScore: number;
    averagePercentage: number;
    highestScore: number;
    overallAccuracy: number;
    subjectPerformance: {
      physics: { averageScore: number; attempts: number };
      chemistry: { averageScore: number; attempts: number };
      biology: { averageScore: number; attempts: number };
    };
    recentResults: Array<{
      attemptId: string;
      testTitle: string;
      testCode: string;
      score: number;
      maxMarks: number;
      percentage: number;
      accuracy: number;
      calculatedAt: string;
    }>;
  };
  generatedAt: string;
};

