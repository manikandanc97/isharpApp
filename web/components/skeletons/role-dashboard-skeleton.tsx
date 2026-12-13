import { BrandLogo } from "@/components/brand-logo";
import { Skeleton, SkeletonStatus } from "@/components/ui/skeleton";

export function RoleDashboardContentSkeleton() {
  return (
    <div className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
      <div className="space-y-2.5">
        <Skeleton className="h-4 w-48 max-w-[75%] bg-emerald-200/70" />
        <Skeleton className="h-3.5 w-64 max-w-full bg-emerald-200/60" />
        <Skeleton className="h-3 w-40 max-w-[70%] bg-emerald-200/50" />
      </div>
    </div>
  );
}

export function RoleDashboardSkeleton() {
  return (
    <SkeletonStatus
      label="Loading dashboard"
      className="min-h-svh bg-slate-50 py-5 text-slate-900 sm:py-7"
    >
      <div className="layout-container space-y-(--space-layout)" data-size="readable">
        <div className="flex items-center justify-between gap-4">
          <BrandLogo priority className="h-9 w-auto" />
        </div>
        <section className="rounded-3xl border border-slate-200 bg-white p-(--layout-card-padding) shadow-sm">
          <div className="flex items-center gap-3">
            <Skeleton className="size-11 rounded-2xl bg-brand-red/35" />
            <div className="space-y-2">
              <Skeleton className="h-3 w-36" />
              <Skeleton className="h-7 w-52 max-w-[65vw] rounded-lg" />
            </div>
          </div>
          <RoleDashboardContentSkeleton />
          <div className="mt-8 flex flex-wrap gap-2 border-t border-slate-100 pt-5">
            {["w-20", "w-16", "w-24"].map((width) => (
              <Skeleton key={width} className={`h-7 ${width} rounded-full`} />
            ))}
          </div>
        </section>
      </div>
    </SkeletonStatus>
  );
}
