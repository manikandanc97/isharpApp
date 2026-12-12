"use client";

import { useCallback, useEffect, useState } from "react";
import { calculateScorecard } from "./demo-test-calculator";
import type {
  DemoTestConfiguration,
  DemoTestPackage,
  LanguageMode,
  ScorecardReport,
  SubjectMode,
  UserAnswerRecord,
} from "./demo-test.types";

export interface CountOption {
  count: number;
  label: string;
  time: string;
  desc: string;
  durationMinutes: number;
}

export interface UseDemoTestWorkflowOptions {
  initialSubject?: SubjectMode;
  initialLanguage?: LanguageMode;
  initialQuestionCount?: number;
}

const AUTHORITATIVE_DEFAULT_OPTIONS = [
  { count: 15, durationMinutes: 20, label: "15 Questions" },
];

export function useDemoTestWorkflow(options: UseDemoTestWorkflowOptions = {}) {
  const {
    initialSubject = "ALL",
    initialLanguage = "ta",
    initialQuestionCount = 15,
  } = options;

  const [phase, setPhase] = useState<
    "otp" | "lobby" | "loading" | "runner" | "scorecard"
  >("loading");
  const [isInitializing, setIsInitializing] = useState(true);
  const [subjectMode, setSubjectMode] = useState<SubjectMode>(initialSubject);
  const [languageMode, setLanguageMode] =
    useState<LanguageMode>(initialLanguage);
  const [questionCount, setQuestionCount] =
    useState<number>(initialQuestionCount);
  const [testPackage, setTestPackage] = useState<DemoTestPackage | null>(null);
  const [report, setReport] = useState<ScorecardReport | null>(null);
  const [submittedAnswers, setSubmittedAnswers] = useState<
    Record<string, UserAnswerRecord>
  >({});
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [configuration, setConfiguration] =
    useState<DemoTestConfiguration | null>(null);

  const hydrateAnswersFromPackage = useCallback((pkg: DemoTestPackage) => {
    const map: Record<string, UserAnswerRecord> = {};
    for (const q of pkg.questions) {
      map[q.id] = {
        questionId: q.id,
        selectedOptionId: q.savedState?.selectedOptionId ?? undefined,
        markedForReview: Boolean(q.savedState?.isMarkedForReview),
        visited: Boolean(q.savedState?.isVisited),
        timeSpentSeconds: q.savedState?.timeSpentSeconds ?? 0,
      };
    }
    return map;
  }, []);

  useEffect(() => {
    let active = true;

    const initDemo = async () => {
      try {
        const [configRes, sessionRes] = await Promise.all([
          fetch("/api/demo/config", { cache: "no-store" }),
          fetch("/api/demo/session", { cache: "no-store" }),
        ]);

        if (!active) return;

        if (configRes.ok) {
          const config = (await configRes.json()) as DemoTestConfiguration;
          setConfiguration(config);
          setSubjectMode(config.defaultSubject);
          setLanguageMode(config.defaultLanguage);
          setQuestionCount(config.defaultQuestionCount);
          if (!config.isEnabled) {
            setErrorMsg("The demo test is currently unavailable.");
          }
        } else {
          setErrorMsg("Demo configuration could not be loaded.");
        }

        const sessionData = sessionRes.ok
          ? ((await sessionRes.json()) as { authenticated?: boolean })
          : { authenticated: false };

        if (!sessionData.authenticated) {
          setPhase("otp");
          return;
        }

        const resumed = await (async () => {
          try {
            const res = await fetch("/api/demo/attempts/active", {
              cache: "no-store",
            });
            if (res.ok && active) {
              const payload = (await res.json()) as {
                attempt?: DemoTestPackage | null;
              };
              const pkg = payload?.attempt ?? null;
              if (
                pkg &&
                pkg.status === "IN_PROGRESS" &&
                (pkg.remainingSeconds ?? 0) > 0
              ) {
                setTestPackage(pkg);
                setSubmittedAnswers(hydrateAnswersFromPackage(pkg));
                setPhase("runner");
                return true;
              }
            }
          } catch {
            // Ignore resume failure
          }
          return false;
        })();

        if (!resumed && active) {
          setPhase("lobby");
        }
      } catch {
        if (active) {
          setErrorMsg("Demo configuration could not be loaded.");
          setPhase("otp");
        }
      } finally {
        if (active) {
          setIsInitializing(false);
        }
      }
    };

    void initDemo();

    return () => {
      active = false;
    };
  }, [hydrateAnswersFromPackage]);

  const handleSubjectChange = useCallback(
    (mode: SubjectMode) => {
      setSubjectMode(mode);
      if (
        configuration &&
        !configuration.countOptions.some((opt) => opt.count === questionCount)
      ) {
        setQuestionCount(configuration.defaultQuestionCount);
      }
    },
    [configuration, questionCount],
  );

  const startNewAttempt = useCallback(
    async (count: number, subject: SubjectMode, language: LanguageMode) => {
      setPhase("loading");
      setErrorMsg("");
      try {
        const idempotencyKey =
          typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

        const res = await fetch("/api/demo/attempts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subject,
            language,
            questionCount: count,
            idempotencyKey,
          }),
          cache: "no-store",
        });

        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
          setErrorMsg(data?.message || "Please verify your mobile number to continue.");
          setPhase("otp");
          return;
        }
        if (!res.ok) {
          throw new Error(
            data?.message || "Failed to start demo test. Please try again.",
          );
        }

        const pkg = data as DemoTestPackage;
        setTestPackage(pkg);
        setReport(null);
        setSubmittedAnswers({});
        setPhase("runner");
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Failed to connect to the test service. Please try again.",
        );
        setPhase("lobby");
      }
    },
    [],
  );

  const handleStartExam = useCallback(() => {
    if (configuration && !configuration.isEnabled) return;
    void startNewAttempt(questionCount, subjectMode, languageMode);
  }, [configuration, startNewAttempt, questionCount, subjectMode, languageMode]);

  const handleExamSubmit = useCallback(
    async (
      answers: Record<string, UserAnswerRecord>,
      timeSpentSeconds: number,
    ) => {
      if (!testPackage) return;
      const attemptId = testPackage.attemptId || testPackage.testId;
      try {
        const res = await fetch(
          `/api/demo/attempts/${encodeURIComponent(attemptId)}/submit`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ answers }),
            cache: "no-store",
          },
        );
        if (res.ok) {
          const finalized = (await res.json()) as DemoTestPackage;
          setTestPackage(finalized);
          setSubmittedAnswers(answers);
          if (finalized.result) {
            setReport(finalized.result);
          } else {
            setReport(
              calculateScorecard(
                finalized.questions,
                answers,
                timeSpentSeconds,
              ),
            );
          }
          setPhase("scorecard");
          return true;
        }
        const errData = await res.json().catch(() => ({}));
        setErrorMsg(
          errData?.message ||
            "Unable to submit demo test. Please try again.",
        );
        return false;
      } catch {
        setErrorMsg(
          "Network error while submitting demo test. Please try again.",
        );
        return false;
      }
    },
    [testPackage],
  );

  const handleOtpVerified = useCallback(() => {
    setErrorMsg("");
    setPhase("lobby");
  }, []);

  const handleRetake = useCallback(() => {
    void startNewAttempt(questionCount, subjectMode, languageMode);
  }, [startNewAttempt, questionCount, subjectMode, languageMode]);

  const resetWorkflow = useCallback(() => {
    setPhase("lobby");
    setSubjectMode(configuration?.defaultSubject ?? initialSubject);
    setReport(null);
    setTestPackage(null);
    setSubmittedAnswers({});
    setErrorMsg("");
  }, [configuration?.defaultSubject, initialSubject]);

  const rawOptions =
    configuration?.countOptions?.length
      ? configuration.countOptions
      : AUTHORITATIVE_DEFAULT_OPTIONS;

  const countOptions: CountOption[] = rawOptions.map((option) => ({
    count: option.count,
    label: option.label,
    time: `${option.durationMinutes} Mins`,
    desc: `${option.count} Questions · ${option.durationMinutes} Mins`,
    durationMinutes: option.durationMinutes,
  }));

  // Single authoritative duration lookup — fixes the 15m -> 14m bug!
  const matchedOption =
    rawOptions.find((option) => option.count === questionCount) ??
    rawOptions[0];
  const estimatedMinutes = matchedOption.durationMinutes;
  const totalPossibleMarks = questionCount * 4;

  const subjectMeta = {
    ALL: {
      name: "All 3 Subjects (Physics + Chemistry + Biology)",
      sub: "Balanced NEET Simulation",
    },
    PHYSICS: {
      name: "Physics",
      sub: "Mechanics, Thermodynamics & Optics",
    },
    CHEMISTRY: {
      name: "Chemistry",
      sub: "Physical, Organic & Inorganic",
    },
    BIOLOGY: {
      name: "Biology",
      sub: "Botany & Zoology",
    },
  }[subjectMode];

  return {
    phase,
    isInitializing,
    setPhase,
    subjectMode,
    setSubjectMode,
    languageMode,
    setLanguageMode,
    questionCount,
    setQuestionCount,
    testPackage,
    report,
    submittedAnswers,
    errorMsg,
    handleSubjectChange,
    handleStartExam,
    handleExamSubmit,
    handleOtpVerified,
    handleRetake,
    resetWorkflow,
    countOptions,
    estimatedMinutes,
    totalPossibleMarks,
    subjectMeta,
    configuration,
  };
}
