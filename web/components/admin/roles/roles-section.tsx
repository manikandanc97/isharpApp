"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Plus, RefreshCw } from "lucide-react";
import { api } from "@/components/admin/admin-api";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/feedback/confirm-dialog";
import { AdminWorkspaceContentSkeleton } from "@/components/skeletons/admin-layout-skeleton";
import { RoleCardsGrid } from "@/components/admin/roles/role-cards-grid";
import { RolePermissionsMatrix } from "@/components/admin/roles/role-permissions-matrix";
import type { RoleDefinition, ScreenPermission } from "@/lib/roles-store";

const RoleEditorDialog = dynamic(
  () =>
    import("@/components/admin/roles/role-editor-dialog").then(
      (m) => m.RoleEditorDialog,
    ),
  { ssr: false },
);

interface RolesSectionProps {
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function RolesSection({ onNotice, onError }: RolesSectionProps) {
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<"create" | "edit">("create");
  const [selectedRole, setSelectedRole] = useState<RoleDefinition | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<RoleDefinition | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(
    async (quiet = false, signal?: AbortSignal) => {
      if (quiet) setRefreshing(true);
      else setLoading(true);
      try {
        const data = await api<{ roles?: RoleDefinition[] } | RoleDefinition[]>(
          "roles",
          { signal },
        );
        if (signal?.aborted) return;
        setRoles(
          Array.isArray(data)
            ? data
            : Array.isArray(data?.roles)
              ? data.roles
              : [],
        );
        if (quiet) {
          onNotice("Roles & permissions synchronized");
        }
      } catch {
        if (!signal?.aborted) {
          onError("Failed to load roles and permissions");
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [onNotice, onError],
  );

  useEffect(() => {
    const controller = new AbortController();
    const frameId = requestAnimationFrame(() => {
      void loadData(false, controller.signal);
    });
    return () => {
      cancelAnimationFrame(frameId);
      controller.abort();
    };
  }, [loadData]);

  const openCreateDialog = () => {
    setEditorMode("create");
    setSelectedRole(null);
    setEditorOpen(true);
  };

  const openEditDialog = (role: RoleDefinition) => {
    setEditorMode("edit");
    setSelectedRole(role);
    setEditorOpen(true);
  };

  const handleSaveRole = async (payload: {
    name: string;
    title: string;
    description: string;
    permissions: ScreenPermission[];
  }) => {
    setSaving(true);
    try {
      const path =
        editorMode === "create"
          ? "roles"
          : `roles/${encodeURIComponent(selectedRole!.id)}`;
      const method = editorMode === "create" ? "POST" : "PATCH";

      await api(path, {
        method,
        body: JSON.stringify(payload),
      });

      setEditorOpen(false);
      onNotice(
        editorMode === "create"
          ? `Role "${payload.name}" created`
          : `Permissions updated for "${selectedRole?.name}"`,
      );
      await loadData(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRole = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api(`roles/${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
      });
      onNotice(`Role "${deleteTarget.name}" deleted`);
      setDeleteTarget(null);
      await loadData(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to delete role");
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <AdminWorkspaceContentSkeleton section="roles" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <p className="text-3xs font-semibold uppercase tracking-wider text-brand-blue">
            Access Control
          </p>
          <h2 className="mt-0.5 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Roles &amp; Permissions
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Manage roles and screen-level Create, Edit, Delete, and View
            permissions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={refreshing || loading}
            onClick={() => void loadData(true)}
            className="gap-1.5 rounded-full bg-white"
          >
            <RefreshCw
              className={`size-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            <span>Sync</span>
          </Button>
          <Button
            size="sm"
            onClick={openCreateDialog}
            className="gap-1.5 rounded-full"
          >
            <Plus className="size-3.5" />
            <span>Add Role</span>
          </Button>
        </div>
      </div>

      <RoleCardsGrid
        roles={roles}
        onEditRole={openEditDialog}
        onDeleteRole={setDeleteTarget}
      />

      <RolePermissionsMatrix roles={roles} />

      {editorOpen && (
        <RoleEditorDialog
          key={`${editorMode}-${selectedRole?.id ?? "new"}`}
          open={editorOpen}
          mode={editorMode}
          role={selectedRole}
          saving={saving}
          onOpenChange={setEditorOpen}
          onSubmit={handleSaveRole}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        onConfirm={handleDeleteRole}
        isLoading={deleting}
        variant="destructive"
        title="Delete Role"
        description={`Are you sure you want to delete ${deleteTarget?.title ?? ""} (${deleteTarget?.name ?? ""})? This action cannot be undone.`}
        confirmLabel={deleting ? "Deleting..." : "Delete Role"}
      />
    </div>
  );
}
