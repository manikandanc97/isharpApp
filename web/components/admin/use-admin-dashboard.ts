"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/components/admin/admin-api";
import {
  isStudentAccount,
  sectionPaths,
  type Course,
  type InternalStudent,
  type Membership,
  type Metrics,
  type Section,
  type User,
} from "@/components/admin/admin-types";
import type { AuthenticatedSession } from "@/lib/auth-session";
import { hasRequiredRole } from "@/lib/role-policy";
import { handleSessionExpired } from "@/lib/session-manager";
import { useAdminActions } from "./use-admin-actions";

export function useAdminDashboard(activeSection: Section = "overview") {
  const router = useRouter();
  const [session, setSession] = useState<AuthenticatedSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [sectionLoading, setSectionLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [overview, setOverview] = useState<{
    metrics: Metrics;
    recentVerifications: Membership[];
  } | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [internalStudents, setInternalStudents] = useState<InternalStudent[]>(
    [],
  );
  const [courses, setCourses] = useState<Course[]>([]);
  const [studentsLoaded, setStudentsLoaded] = useState(false);
  const [coursesLoaded, setCoursesLoaded] = useState(false);

  const studentsLoadedRef = useRef(false);
  const coursesLoadedRef = useRef(false);
  const activeSectionRef = useRef(activeSection);
  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    activeSectionRef.current = activeSection;
  }, [activeSection]);

  const navigateToSection = useCallback(
    (nextSection: Section) => {
      router.push(sectionPaths[nextSection]);
    },
    [router],
  );

  const fetchStudentsSectionData = useCallback(async (signal?: AbortSignal) => {
    const seq = ++requestSeqRef.current;
    const [userData, rosterData] = await Promise.all([
      api<User[]>("users", { signal }),
      api<InternalStudent[]>("internal-students", { signal }),
    ]);
    if (signal?.aborted || requestSeqRef.current !== seq) return;
    // Keep the UI student-only if an older API instance briefly returns a
    // broader profile list during a rolling deployment.
    setUsers(userData.filter(isStudentAccount));
    setInternalStudents(rosterData);
    studentsLoadedRef.current = true;
    setStudentsLoaded(true);
  }, []);

  const fetchCoursesSectionData = useCallback(async (signal?: AbortSignal) => {
    const seq = ++requestSeqRef.current;
    const courseData = await api<Course[]>("catalog", { signal });
    if (signal?.aborted || requestSeqRef.current !== seq) return;
    setCourses(courseData);
    coursesLoadedRef.current = true;
    setCoursesLoaded(true);
  }, []);

  const loadAll = useCallback(
    async (quiet = false) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      if (quiet) setRefreshing(true);
      else setLoading(true);
      setError("");
      try {
        const sessionResponse = await fetch("/api/session", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (sessionResponse.status === 401 || sessionResponse.status === 403) {
          handleSessionExpired({ destination: "/administration" });
          return;
        }
        if (!sessionResponse.ok)
          throw new Error("Authentication service is unavailable");
        const currentSession =
          (await sessionResponse.json()) as AuthenticatedSession;
        if (!hasRequiredRole(currentSession.roles, "ADMIN")) {
          handleSessionExpired({ destination: "/administration" });
          return;
        }
        if (controller.signal.aborted) return;
        setSession(currentSession);

        const tasks: Promise<unknown>[] = [
          api<{ metrics: Metrics; recentVerifications: Membership[] }>(
            "overview",
            { signal: controller.signal },
          ).then((overviewData) => {
            if (!controller.signal.aborted) setOverview(overviewData);
          }),
        ];

        if (
          activeSectionRef.current === "students" ||
          (quiet && studentsLoadedRef.current)
        ) {
          tasks.push(fetchStudentsSectionData(controller.signal));
        }
        if (
          activeSectionRef.current === "courses" ||
          (quiet && coursesLoadedRef.current)
        ) {
          tasks.push(fetchCoursesSectionData(controller.signal));
        }

        await Promise.all(tasks);
      } catch (loadError) {
        if (loadError instanceof DOMException && loadError.name === "AbortError") {
          return;
        }
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load admin dashboard",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [fetchCoursesSectionData, fetchStudentsSectionData],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => void loadAll(), 0);
    return () => {
      window.clearTimeout(timer);
      abortControllerRef.current?.abort();
    };
  }, [loadAll]);

  // Lazy-load section-specific data when switching to students or courses
  useEffect(() => {
    if (!session) return;
    if (activeSection === "students" && !studentsLoadedRef.current) {
      const controller = new AbortController();
      setSectionLoading(true);
      void fetchStudentsSectionData(controller.signal)
        .catch((err) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setError(
            err instanceof Error ? err.message : "Unable to load students",
          );
        })
        .finally(() => {
          if (!controller.signal.aborted) setSectionLoading(false);
        });
      return () => controller.abort();
    }
    if (activeSection === "courses" && !coursesLoadedRef.current) {
      const controller = new AbortController();
      setSectionLoading(true);
      void fetchCoursesSectionData(controller.signal)
        .catch((err) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setError(
            err instanceof Error ? err.message : "Unable to load courses",
          );
        })
        .finally(() => {
          if (!controller.signal.aborted) setSectionLoading(false);
        });
      return () => controller.abort();
    }
    setSectionLoading(false);
  }, [activeSection, fetchCoursesSectionData, fetchStudentsSectionData, session]);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3000);
  }, []);

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    setError("");
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      handleSessionExpired({ destination: "/administration", reason: "logged_out" });
    } catch (signOutError) {
      setError(
        signOutError instanceof Error
          ? signOutError.message
          : "Sign out failed. Please try again.",
      );
      setSigningOut(false);
    }
  }

  const pendingNotificationCount = overview?.metrics.pendingVerifications ?? 0;
  const recentPendingVerifications = useMemo(
    () =>
      overview?.recentVerifications
        .filter(
          (membership) =>
            membership.status === "PENDING" &&
            membership.studentCategory === "INTERNAL",
        )
        .slice(0, 4) ?? [],
    [overview],
  );

  const administratorLabel = session?.displayName || "Academy Administrator";

  const {
    setUserActive,
    openAccessDialog,
    accessDialogUser,
    closeAccessDialog,
    executeManageStudentAccess,
    createCourse,
    toggleCourse,
  } = useAdminActions({
    setUsers,
    setCourses,
    loadAll,
    showNotice,
    setError,
  });

  return {
    router,
    session,
    loading,
    sectionLoading,
    studentsLoaded,
    coursesLoaded,
    refreshing,
    signingOut,
    logoutDialogOpen,
    setLogoutDialogOpen,
    sidebarOpen,
    setSidebarOpen,
    error,
    setError,
    notice,
    setNotice,
    overview,
    users,
    setUsers,
    internalStudents,
    setInternalStudents,
    courses,
    navigateToSection,
    loadAll,
    showNotice,
    signOut,
    pendingNotificationCount,
    recentPendingVerifications,
    administratorLabel,
    setUserActive,
    manageStudentAccess: openAccessDialog,
    accessDialogUser,
    closeAccessDialog,
    executeManageStudentAccess,
    createCourse,
    toggleCourse,
  };
}
