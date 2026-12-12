"use client";

import { CheckCircle2 } from "lucide-react";
import {
  SCREEN_MODULES,
  type RoleDefinition,
  type ScreenPermission,
} from "@/lib/roles-store";

function PermissionSummaryBadge({ perm }: { perm?: ScreenPermission }) {
  if (
    !perm ||
    (!perm.canRead && !perm.canCreate && !perm.canEdit && !perm.canDelete)
  ) {
    return <span className="text-xs text-slate-300">—</span>;
  }

  if (perm.canRead && perm.canCreate && perm.canEdit && perm.canDelete) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/15">
        <CheckCircle2 className="size-3.5 text-emerald-600" />
        <span>Full Control</span>
      </span>
    );
  }

  const actions: string[] = [];
  if (perm.canRead) actions.push("View");
  if (perm.canCreate) actions.push("Create");
  if (perm.canEdit) actions.push("Edit");
  if (perm.canDelete) actions.push("Delete");

  return (
    <span className="inline-flex items-center rounded-full bg-slate-100/90 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
      {actions.join(" · ")}
    </span>
  );
}

export function RolePermissionsMatrix({ roles }: { roles: RoleDefinition[] }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
      <div className="border-b border-slate-200/80 bg-slate-50/50 p-5 sm:px-7">
        <h3 className="text-base font-bold tracking-tight text-slate-900">
          Screen &amp; Module Permissions Matrix
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Live breakdown of View, Create, Edit, and Delete access per role
        </p>
      </div>

      <div
        className="overflow-x-auto"
        tabIndex={0}
        role="region"
        aria-label="Screen and module permissions matrix"
      >
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-3xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-5 py-3">Module / Screen</th>
              {roles.map((role) => (
                <th key={role.id} className="px-5 py-3">
                  {role.title} ({role.name})
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {SCREEN_MODULES.map((screen) => (
              <tr key={screen.id} className="transition hover:bg-slate-50/70">
                <td className="px-5 py-3.5 font-semibold text-slate-900">
                  {screen.label}
                </td>
                {roles.map((role) => {
                  const perm = role.permissions.find(
                    (p) => p.screenId === screen.id,
                  );
                  return (
                    <td key={role.id} className="px-5 py-3.5">
                      <PermissionSummaryBadge perm={perm} />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
