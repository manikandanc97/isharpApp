import { skeletonItems, SkeletonLines } from "@/components/skeletons/skeleton-primitives";
import { Skeleton } from "@/components/ui/skeleton";

function PanelTitle({ width = "w-40" }: { width?: string }) {
  return (
    <div className="space-y-2">
      <Skeleton className={`h-4 ${width}`} />
      <Skeleton className="h-3 w-72 max-w-full" />
    </div>
  );
}

function FieldSkeleton({ wide = false }: { wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <Skeleton className="mb-1.5 h-3 w-24" />
      <Skeleton className="h-9 w-full rounded-lg" />
    </div>
  );
}

export function LoginDemoControlSkeleton() {
  return (
    <div className="space-y-5" aria-hidden="true">
      {/* Header matching LoginDemoControlTab */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Skeleton className="size-11 shrink-0 rounded-xl bg-indigo-100/80" />
          <SkeletonLines widths={["w-44", "w-80 max-w-full"]} lineClassName="first:h-4 last:h-3" />
        </div>
        <Skeleton className="h-9 w-36 rounded-full" />
      </section>

      {/* 2 Underline Tabs (Demo Leads / Settings) */}
      <div className="flex items-center gap-6 border-b border-slate-200 pb-2.5">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-4 w-24" />
      </div>

      {/* Default Tab: DemoLeadsTab (4 KPI cards + filter bar + table) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {skeletonItems(4).map((item) => (
          <div
            key={item}
            className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <SkeletonLines widths={["w-24", "w-14"]} lineClassName="first:h-3 last:h-7" />
            <Skeleton className="size-10 rounded-xl" />
          </div>
        ))}
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/40 p-4 sm:flex-row sm:items-center sm:justify-between">
          <Skeleton className="h-9 w-full max-w-sm rounded-lg" />
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-9 w-32 rounded-lg" />
            <Skeleton className="h-9 w-28 rounded-lg" />
          </div>
        </div>
        <div className="divide-y divide-slate-100">
          {skeletonItems(5).map((row) => (
            <div key={row} className="flex items-center justify-between gap-4 px-5 py-3.5">
              <SkeletonLines widths={["w-36", "w-24"]} />
              <Skeleton className="hidden h-4 w-28 sm:block" />
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-7 w-16 rounded-lg" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function MockTestsTabSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="grid gap-4 sm:grid-cols-3">
        {skeletonItems(3).map((item) => (
          <div key={item} className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <Skeleton className="size-11 rounded-xl bg-indigo-100/70" />
            <SkeletonLines widths={["w-12", "w-32"]} lineClassName="first:h-7 last:h-3" />
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(350px,0.8fr)]">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <PanelTitle width="w-52" />
            <Skeleton className="h-8 w-20 rounded-full" />
          </div>
          <Skeleton className="mt-5 h-24 w-full rounded-xl bg-indigo-100/60" />
          <Skeleton className="mt-4 h-20 w-full rounded-xl bg-blue-100/60" />
          <div className="mt-5 space-y-3.5 border-t border-slate-100 pt-5">
            <div className="grid gap-3 sm:grid-cols-2"><FieldSkeleton /><FieldSkeleton /></div>
            <FieldSkeleton />
            <Skeleton className="h-16 w-full rounded-lg" />
            <Skeleton className="h-16 w-full rounded-lg" />
            <Skeleton className="h-10 w-full rounded-full bg-brand-red/30" />
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <PanelTitle width="w-36" />
            <Skeleton className="h-7 w-16 rounded-lg" />
          </div>
          {skeletonItems(4).map((item) => (
            <div key={item} className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <Skeleton className="h-5 w-24 rounded-md" />
              <Skeleton className="mt-2 h-4 w-3/4" />
              <div className="mt-3 flex gap-3">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-3 w-16" />
              </div>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
