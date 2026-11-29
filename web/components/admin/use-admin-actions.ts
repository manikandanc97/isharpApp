import { useState } from "react";
import { api } from "@/components/admin/admin-api";
import type { Course, User } from "@/components/admin/admin-types";

interface UseAdminActionsOptions {
  setUsers: React.Dispatch<React.SetStateAction<User[]>>;
  setCourses: React.Dispatch<React.SetStateAction<Course[]>>;
  loadAll: (quiet?: boolean) => Promise<void>;
  showNotice: (message: string) => void;
  setError: React.Dispatch<React.SetStateAction<string>>;
}

export function useAdminActions({
  setUsers,
  setCourses,
  loadAll,
  showNotice,
  setError,
}: UseAdminActionsOptions) {
  const [accessDialogUser, setAccessDialogUser] = useState<User | null>(null);

  async function setUserActive(user: User) {
    try {
      const nextActive = !user.isActive;
      await api(`users/${user.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: nextActive }),
      });
      setUsers((current) =>
        current.map((item) =>
          item.id === user.id ? { ...item, isActive: nextActive } : item,
        ),
      );
      showNotice(
        `${user.displayName} account ${user.isActive ? "suspended" : "activated"}`,
      );
    } catch (mutationError) {
      setError(
        mutationError instanceof Error
          ? mutationError.message
          : "User status update failed",
      );
    }
  }

  function openAccessDialog(user: User) {
    setAccessDialogUser(user);
  }

  function closeAccessDialog() {
    setAccessDialogUser(null);
  }

  async function executeManageStudentAccess(params: {
    paymentStatus: string;
    paidAccessUntil: string;
    reason: string;
  }) {
    const user = accessDialogUser;
    if (!user) return;
    const membership = user.institutionMembership;
    if (!membership) return;
    const category = "EXTERNAL" as const;
    await api(`memberships/${membership.id}/access`, {
      method: "PATCH",
      body: JSON.stringify({
        studentCategory: category,
        paymentStatus: params.paymentStatus,
        paidAccessUntil: params.paidAccessUntil
          ? `${params.paidAccessUntil}T23:59:59.999Z`
          : null,
        reason: params.reason,
      }),
    });
    showNotice(
      `${user.displayName}: external ${params.paymentStatus.toLowerCase()} access`,
    );
    await loadAll(true);
  }

  async function createCourse(data: {
    code: string;
    title: string;
    description: string;
  }) {
    await api("courses", { method: "POST", body: JSON.stringify(data) });
    showNotice(`Course "${data.title}" successfully created`);
    await loadAll(true);
  }

  async function toggleCourse(course: Course) {
    try {
      await api(`courses/${course.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !course.isActive }),
      });
      setCourses((current) =>
        current.map((item) =>
          item.id === course.id ? { ...item, isActive: !item.isActive } : item,
        ),
      );
      showNotice(
        `Course "${course.title}" ${course.isActive ? "archived" : "published"}`,
      );
    } catch (mutationError) {
      setError(
        mutationError instanceof Error
          ? mutationError.message
          : "Course update failed",
      );
    }
  }

  return {
    setUserActive,
    openAccessDialog,
    accessDialogUser,
    closeAccessDialog,
    executeManageStudentAccess,
    createCourse,
    toggleCourse,
  };
}
