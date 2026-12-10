import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { ScreenModuleId, ScreenPermission } from "@/lib/roles-store";

interface RolePermissionSelectorProps {
  permissions: ScreenPermission[];
  isAdminSystemRole: boolean;
  onToggleAction: (
    screenId: ScreenModuleId,
    field: "canRead" | "canCreate" | "canEdit" | "canDelete",
    checked: boolean,
  ) => void;
  onToggleRowAll: (screenId: ScreenModuleId, checked: boolean) => void;
  onApplyPreset: (preset: "full" | "view" | "clear") => void;
}

export function RolePermissionSelector({
  permissions,
  isAdminSystemRole,
  onToggleAction,
  onToggleRowAll,
  onApplyPreset,
}: RolePermissionSelectorProps) {
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Screen &amp; Action Permissions
        </Label>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={() => onApplyPreset("full")}
          >
            Full Control
          </Button>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={() => onApplyPreset("view")}
          >
            View Only
          </Button>
          <Button
            type="button"
            size="xs"
            variant="ghost"
            onClick={() => onApplyPreset("clear")}
          >
            Clear All
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-3.5 py-2.5">Screen / Module</th>
              <th className="px-2.5 py-2.5 text-center">View</th>
              <th className="px-2.5 py-2.5 text-center">Create</th>
              <th className="px-2.5 py-2.5 text-center">Edit</th>
              <th className="px-2.5 py-2.5 text-center">Delete</th>
              <th className="px-2.5 py-2.5 text-center">All</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {permissions.map((perm) => {
              const allChecked =
                perm.canRead && perm.canCreate && perm.canEdit && perm.canDelete;
              const lockedRolesRow =
                isAdminSystemRole && perm.screenId === "roles";

              return (
                <tr key={perm.screenId} className="hover:bg-slate-50/60">
                  <td className="px-3.5 py-2.5 font-medium text-slate-800">
                    <span className="inline-flex items-center gap-1.5">
                      {perm.module}
                      {lockedRolesRow && (
                        <Lock
                          className="size-3 text-slate-400"
                          aria-label="Protected admin permission"
                        />
                      )}
                    </span>
                  </td>
                  <td className="px-2.5 py-2.5 text-center">
                    <div className="flex justify-center">
                      <Checkbox
                        aria-label={`View permissions for ${perm.module}`}
                        checked={perm.canRead}
                        disabled={lockedRolesRow}
                        onCheckedChange={(checked) =>
                          onToggleAction(
                            perm.screenId,
                            "canRead",
                            Boolean(checked),
                          )
                        }
                      />
                    </div>
                  </td>
                  <td className="px-2.5 py-2.5 text-center">
                    <div className="flex justify-center">
                      <Checkbox
                        aria-label={`Create permissions for ${perm.module}`}
                        checked={perm.canCreate}
                        disabled={lockedRolesRow}
                        onCheckedChange={(checked) =>
                          onToggleAction(
                            perm.screenId,
                            "canCreate",
                            Boolean(checked),
                          )
                        }
                      />
                    </div>
                  </td>
                  <td className="px-2.5 py-2.5 text-center">
                    <div className="flex justify-center">
                      <Checkbox
                        aria-label={`Edit permissions for ${perm.module}`}
                        checked={perm.canEdit}
                        disabled={lockedRolesRow}
                        onCheckedChange={(checked) =>
                          onToggleAction(
                            perm.screenId,
                            "canEdit",
                            Boolean(checked),
                          )
                        }
                      />
                    </div>
                  </td>
                  <td className="px-2.5 py-2.5 text-center">
                    <div className="flex justify-center">
                      <Checkbox
                        aria-label={`Delete permissions for ${perm.module}`}
                        checked={perm.canDelete}
                        disabled={lockedRolesRow}
                        onCheckedChange={(checked) =>
                          onToggleAction(
                            perm.screenId,
                            "canDelete",
                            Boolean(checked),
                          )
                        }
                      />
                    </div>
                  </td>
                  <td className="px-2.5 py-2.5 text-center">
                    <div className="flex justify-center">
                      <Checkbox
                        aria-label={`All permissions for ${perm.module}`}
                        checked={allChecked}
                        disabled={lockedRolesRow}
                        onCheckedChange={(checked) =>
                          onToggleRowAll(perm.screenId, Boolean(checked))
                        }
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
