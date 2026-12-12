"use client";

import { CheckCircle2, Pencil, ShieldOff, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  SCREEN_MODULES,
  type RoleDefinition,
  type ScreenPermission,
} from "@/lib/roles-store";

interface RoleCardsGridProps {
  roles: RoleDefinition[];
  onEditRole: (role: RoleDefinition) => void;
  onDeleteRole: (role: RoleDefinition) => void;
}

const MAX_VISIBLE_MODULE_PILLS = 3;

function getShortModuleLabel(label: string): string {
  return label.split(" & ")[0];
}

function getAccessCapabilitySummary(activeScreens: ScreenPermission[]): string {
  const hasCreate = activeScreens.some((p) => p.canCreate);
  const hasEdit = activeScreens.some((p) => p.canEdit);
  const hasDelete = activeScreens.some((p) => p.canDelete);

  if (!hasCreate && !hasEdit && !hasDelete) {
    return "View-only access";
  }

  const actions = ["View"];
  if (hasCreate) actions.push("Create");
  if (hasEdit) actions.push("Edit");
  if (hasDelete) actions.push("Delete");
  return actions.join(" · ");
}

export function RoleCardsGrid({
  roles,
  onEditRole,
  onDeleteRole,
}: RoleCardsGridProps) {
  return (
    <div
      className={`grid gap-5 ${
        roles.length >= 3 ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2"
      }`}
    >
      {roles.map((role) => {
        const activeScreens = role.permissions.filter(
          (p) => p.canRead || p.canCreate || p.canEdit || p.canDelete,
        );
        const fullControlCount = role.permissions.filter(
          (p) => p.canRead && p.canCreate && p.canEdit && p.canDelete,
        ).length;
        const isFullControl = fullControlCount === SCREEN_MODULES.length;
        const coveragePercent = Math.round(
          (activeScreens.length / SCREEN_MODULES.length) * 100,
        );
        const visibleModules = activeScreens.slice(0, MAX_VISIBLE_MODULE_PILLS);
        const remainingModulesCount =
          activeScreens.length - visibleModules.length;

        return (
          <div
            key={role.id}
            className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs transition-all duration-200 hover:border-brand-blue/30 hover:shadow-md"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-brand-blue/8 px-2.5 py-1 text-[11px] font-bold tracking-wider text-brand-blue ring-1 ring-inset ring-brand-blue/15">
                    {role.name}
                  </span>
                  {role.isSystem && (
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Core
                    </span>
                  )}
                </div>
                <span className="flex items-center gap-1.5 text-xs font-medium tabular-nums text-slate-500">
                  <Users className="size-3.5 text-slate-400" />
                  <span>
                    {role.usersCount} {role.usersCount === 1 ? "user" : "users"}
                  </span>
                </span>
              </div>

              <h3 className="mt-4 text-base font-bold tracking-tight text-slate-900">
                {role.title}
              </h3>
              <p className="mt-1 min-h-10 text-xs leading-relaxed text-slate-500">
                {role.description || "Custom access role."}
              </p>

              <div className="mt-5 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Screen Access
                  </span>
                  {isFullControl ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                      <CheckCircle2 className="size-3.5 text-emerald-600" />
                      <span>Full Control</span>
                    </span>
                  ) : (
                    <span className="text-xs font-semibold tabular-nums text-slate-700">
                      {activeScreens.length}/{SCREEN_MODULES.length} screens
                    </span>
                  )}
                </div>

                <div
                  className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80"
                  aria-hidden="true"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isFullControl
                        ? "bg-emerald-600"
                        : activeScreens.length > 0
                          ? "bg-brand-blue"
                          : "bg-slate-300"
                    }`}
                    style={{ width: `${coveragePercent}%` }}
                  />
                </div>

                {activeScreens.length === 0 ? (
                  <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-400">
                    <ShieldOff className="size-3.5 shrink-0" />
                    <span>No admin screen access assigned</span>
                  </div>
                ) : isFullControl ? (
                  <p className="mt-3 text-xs text-slate-600">
                    Unrestricted access across all {SCREEN_MODULES.length}{" "}
                    modules
                  </p>
                ) : (
                  <div className="mt-3 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {visibleModules.map((p) => (
                        <span
                          key={p.screenId}
                          className="rounded-md border border-slate-200/80 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700"
                        >
                          {getShortModuleLabel(p.module)}
                        </span>
                      ))}
                      {remainingModulesCount > 0 && (
                        <span className="rounded-md bg-slate-200/60 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          +{remainingModulesCount} more
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-medium text-slate-500">
                      {getAccessCapabilitySummary(activeScreens)}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => onEditRole(role)}
                className="gap-1.5 rounded-lg"
              >
                <Pencil className="size-3" />
                <span>Edit Permissions</span>
              </Button>
              {!role.isSystem && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => onDeleteRole(role)}
                  className="gap-1 rounded-lg text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="size-3" />
                  <span>Delete</span>
                </Button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
