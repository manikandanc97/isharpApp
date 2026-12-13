import { BrandLogo } from "@/components/brand-logo";
import {
  AdminWorkspaceContentSkeleton,
  type AdminSkeletonSection,
} from "@/components/skeletons/admin/admin-content-skeleton";
import { SkeletonLines } from "@/components/skeletons/skeleton-primitives";
import { Skeleton, SkeletonStatus } from "@/components/ui/skeleton";

function AdminSidebarSkeleton({ section }: { section: AdminSkeletonSection }) {
  const operationSections: AdminSkeletonSection[] = [
    "overview",
    "students",
    "courses",
    "questions",
    "test-series",
    "results",
  ];
  const systemSections: AdminSkeletonSection[] = [
    "roles",
    "settings",
    "audit-logs",
  ];

  const renderGroup = (
    items: AdminSkeletonSection[],
    isSystem = false,
  ) => (
    <div className="space-y-1">
      <div className="mb-2 px-3">
        <Skeleton className="h-2.5 w-28" />
      </div>
      {items.map((key) => {
        const isActive =
          section === key || (key === "test-series" && section === "tests");
        return (
          <div
            key={key}
            className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 ${
              isActive ? "bg-brand-blue shadow-xs" : ""
            }`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <Skeleton
                className={`size-8 shrink-0 rounded-lg ${
                  isActive ? "bg-white/20" : "bg-slate-100"
                }`}
              />
              <Skeleton
                className={`h-3.5 ${
                  isSystem ? "w-24" : "w-28"
                } ${isActive ? "bg-white/30" : ""}`}
              />
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-(--layout-sidebar-width) flex-col border-r border-slate-200 bg-white shadow-xs lg:flex">
      <div className="flex h-(--layout-app-header-height) items-center border-b border-slate-100 px-(--layout-page-inline)">
        <BrandLogo priority className="h-9 w-auto" />
      </div>

      <div className="flex-1 space-y-6 overflow-y-auto px-4 py-5 pr-3">
        {renderGroup(operationSections)}
        <div className="border-t border-slate-100 pt-3">
          {renderGroup(systemSections, true)}
        </div>
      </div>

      <div className="border-t border-slate-100 p-4">
        <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/50 p-3">
          <div className="flex min-w-0 items-center gap-3">
            <Skeleton className="size-9 shrink-0 rounded-lg bg-blue-50" />
            <SkeletonLines className="min-w-0 flex-1" widths={["w-24", "w-16"]} />
          </div>
          <Skeleton className="size-8 shrink-0 rounded-lg" />
        </div>
      </div>
    </aside>
  );
}

function AdminTopbarSkeleton() {
  return (
    <header className="sticky top-0 z-20 flex h-(--layout-app-header-height) items-center justify-between border-b border-slate-200/80 bg-white/95 px-(--layout-page-inline) backdrop-blur-sm">
      <div className="flex items-center gap-3">
        <Skeleton className="size-9 rounded-lg lg:hidden" />
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Skeleton className="size-1.5 rounded-full bg-emerald-400" />
            <Skeleton className="h-2.5 w-24" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-5 w-44 rounded-md" />
            <Skeleton className="hidden h-5 w-28 rounded-full sm:inline-flex" />
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2.5">
        <Skeleton className="size-8 rounded-lg" />
        <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pr-2 pl-1.5 sm:pr-3">
          <Skeleton className="size-7 rounded-full" />
          <Skeleton className="hidden h-3 w-12 sm:block" />
          <Skeleton className="size-3.5 rounded" />
        </div>
      </div>
    </header>
  );
}

export function AdminLayoutSkeleton({
  section = "overview",
}: {
  section?: AdminSkeletonSection;
}) {
  return (
    <SkeletonStatus
      label={`Loading admin ${section} page`}
      className="relative min-h-svh overflow-x-clip bg-slate-50 font-sans text-slate-900 antialiased selection:bg-brand-red selection:text-white"
    >
      <AdminSidebarSkeleton section={section} />
      <div className="min-w-0 lg:pl-(--layout-sidebar-width)">
        <AdminTopbarSkeleton />
        <main>
          <div className="layout-container pt-4 pb-8 sm:pt-5 sm:pb-10" data-size="workspace">
            <AdminWorkspaceContentSkeleton section={section} />
          </div>
        </main>
      </div>
    </SkeletonStatus>
  );
}
