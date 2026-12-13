import { BrandLogo } from "@/components/brand-logo";
import { skeletonItems, SkeletonLines } from "@/components/skeletons/skeleton-primitives";
import { Skeleton, SkeletonStatus } from "@/components/ui/skeleton";

export function LuxuryDashboardSkeleton() {
  return (
    <SkeletonStatus
      label="Loading student portal"
      className="flex min-h-screen flex-col bg-background font-sans text-slate-900 antialiased"
    >
      {/* Header matching StudentHeader */}
      <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-brand-red via-brand-blue to-emerald-500" />
        <div
          className="layout-container flex h-(--layout-site-header-height) items-center justify-between gap-4"
          data-size="workspace"
        >
          <div className="flex items-center gap-3 sm:gap-4">
            <BrandLogo priority className="h-8.5 w-auto sm:h-9" />
            <div className="hidden h-5 w-px bg-slate-200 sm:block" />
            <div className="hidden items-center gap-2 sm:flex">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-5 w-24 rounded-full bg-emerald-100/80" />
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Skeleton className="h-8 w-24 rounded-full sm:w-44" />
            <Skeleton className="h-9 w-9 rounded-full md:w-28" />
          </div>
        </div>
      </header>

      {/* Main Content matching StudentDashboard */}
      <main className="flex-1">
        <div
          className="layout-container space-y-5 pt-4 pb-8 sm:space-y-6 sm:pt-5 sm:pb-10"
          data-size="workspace"
        >
          {/* StudentTabNav (4 pill tabs) */}
          <div className="relative border-b border-slate-200/90 pb-3">
            <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 no-scrollbar sm:gap-2">
              <Skeleton className="h-9 w-28 shrink-0 rounded-full bg-brand-blue/25" />
              <Skeleton className="h-9 w-20 shrink-0 rounded-full" />
              <Skeleton className="h-9 w-32 shrink-0 rounded-full" />
              <Skeleton className="h-9 w-36 shrink-0 rounded-full" />
            </div>
          </div>

          {/* Academy Welcome Hero Banner matching StudentOverviewTab */}
          <section className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-gradient-to-br from-white via-slate-50/50 to-indigo-50/30 p-6 shadow-sm sm:p-8">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
              <div className="space-y-3">
                <Skeleton className="h-6 w-36 rounded-full bg-emerald-100/80" />
                <Skeleton className="h-8 w-80 max-w-full rounded-xl sm:h-9" />
                <Skeleton className="h-4 w-96 max-w-full" />
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Skeleton className="h-8 w-36 rounded-xl" />
                  <Skeleton className="h-8 w-48 rounded-xl" />
                </div>
              </div>
              <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row lg:flex-col lg:items-end">
                <Skeleton className="h-10 w-52 rounded-full bg-brand-red/30" />
                <Skeleton className="h-9 w-40 rounded-full" />
              </div>
            </div>
          </section>

          {/* 5 Stat Cards Grid matching StudentOverviewStatGrid */}
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
            {skeletonItems(5).map((item) => (
              <div
                key={item}
                className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs"
              >
                <div className="flex items-center justify-between">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="size-8 rounded-xl" />
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <Skeleton className="h-7 w-14 rounded-lg" />
                  <Skeleton className="h-5 w-14 rounded-full" />
                </div>
                {(item === 1 || item === 2) && (
                  <Skeleton className="mt-2.5 h-1.5 w-full rounded-full" />
                )}
                <Skeleton className="mt-2 h-3 w-24" />
              </div>
            ))}
          </div>

          {/* Upcoming Mock + Syllabus Panels */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="flex flex-col justify-between space-y-4 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xs">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <SkeletonLines widths={["w-40", "w-56 max-w-full"]} />
                  <Skeleton className="h-6 w-20 rounded-full" />
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {skeletonItems(3).map((metric) => (
                    <Skeleton key={metric} className="h-14 rounded-2xl" />
                  ))}
                </div>
                <Skeleton className="h-10 w-full rounded-2xl" />
              </div>
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-9 w-32 rounded-full bg-brand-red/30" />
                </div>
                <Skeleton className="h-9 w-full rounded-2xl bg-emerald-50/90" />
              </div>
            </div>

            <div className="flex flex-col justify-between space-y-4 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xs">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <SkeletonLines widths={["w-44", "w-52 max-w-full"]} />
                  <Skeleton className="h-8 w-24 rounded-full" />
                </div>
                <div className="space-y-3">
                  {skeletonItems(3).map((row) => (
                    <div
                      key={row}
                      className="flex items-center justify-between rounded-2xl border border-slate-100 p-3.5"
                    >
                      <SkeletonLines className="flex-1" widths={["w-32", "w-48 max-w-full"]} />
                      <Skeleton className="h-6 w-16 rounded-full" />
                    </div>
                  ))}
                </div>
              </div>
              <Skeleton className="h-10 w-full rounded-2xl bg-slate-100" />
            </div>
          </div>

          {/* Bottom 3-column Activity Section (StudentActivitySection) */}
          <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xs">
            <div className="grid gap-6 md:grid-cols-3">
              {skeletonItems(3).map((col) => (
                <div key={col} className="flex items-start gap-3.5">
                  <Skeleton className="size-10 shrink-0 rounded-2xl" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-28" />
                    <Skeleton className="h-5 w-36" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </SkeletonStatus>
  );
}

export function StudentTabPanelSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xs">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <SkeletonLines widths={["w-48", "w-72 max-w-full"]} />
          <Skeleton className="h-9 w-36 rounded-full" />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {skeletonItems(3).map((item) => (
          <div
            key={item}
            className="space-y-3 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-2xs"
          >
            <Skeleton className="h-5 w-24 rounded-full" />
            <Skeleton className="h-5 w-3/4" />
            <SkeletonLines widths={["w-full", "w-2/3"]} />
            <Skeleton className="h-9 w-full rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
