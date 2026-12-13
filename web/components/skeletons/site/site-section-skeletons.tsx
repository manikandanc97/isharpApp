import {
  skeletonItems,
  SkeletonLines,
  SkeletonSectionHeading,
} from "@/components/skeletons/skeleton-primitives";
import { Skeleton } from "@/components/ui/skeleton";

export function FeatureSkeleton() {
  return (
    <section className="layout-section border-b border-slate-200/80 bg-white">
      <div className="layout-container flex flex-col gap-(--space-layout)">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <SkeletonSectionHeading />
          <div className="w-full max-w-md space-y-2 sm:flex sm:flex-col sm:items-end">
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-4/5" />
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 sm:grid-cols-4">
            {skeletonItems(4).map((item) => (
              <div
                key={item}
                className="flex items-center justify-between gap-2 px-3.5 py-3 sm:px-5 sm:py-3.5"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <Skeleton className="h-3 w-5 shrink-0" />
                  <SkeletonLines
                    className="min-w-0 flex-1 space-y-1.5"
                    lineClassName="h-3"
                    widths={["w-4/5", "w-3/5"]}
                  />
                </div>
                <Skeleton className="hidden size-3.5 shrink-0 rounded-full sm:block" />
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-12">
            <div className="flex flex-col justify-between space-y-5 border-b border-slate-200 p-5 sm:p-7 lg:col-span-7 lg:border-r lg:border-b-0 lg:p-8">
              <div className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <Skeleton className="h-6 w-28 rounded-full" />
                  <Skeleton className="h-3 w-20" />
                </div>
                <div className="min-h-14 space-y-2">
                  <Skeleton className="h-7 w-4/5" />
                  <Skeleton className="h-7 w-2/5" />
                </div>
                <SkeletonLines
                  className="min-h-10"
                  lineClassName="h-3.5"
                  widths={["w-full", "w-3/4"]}
                />
                <div className="space-y-2">
                  {skeletonItems(3).map((item) => (
                    <Skeleton key={item} className="h-9 w-full rounded-xl" />
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/6 pt-3.5">
                <Skeleton className="h-9 w-36 rounded-full" />
                <Skeleton className="h-6 w-28 rounded-full" />
              </div>
            </div>
            <div className="flex items-center justify-center bg-slate-50 p-4 sm:p-6 lg:col-span-5">
              <Skeleton className="h-64 w-full max-w-95 rounded-2xl bg-slate-900 sm:h-70 lg:h-75" />
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2.5 sm:px-6">
            <Skeleton className="h-3.5 w-36" />
            <div className="hidden items-center gap-1.5 sm:flex">
              {skeletonItems(4).map((dot) => (
                <Skeleton key={dot} className="h-1.5 w-4 rounded-full" />
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <Skeleton className="size-7.5 rounded-full" />
              <Skeleton className="size-7.5 rounded-full" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function AchievementSkeleton() {
  return (
    <section className="layout-section border-y border-blue-900/40 bg-gradient-to-br from-[#151d5c] via-[#1a2574] to-[#111749]">
      <div className="layout-container grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-5">
          <SkeletonSectionHeading dark />
          <div className="mt-6 space-y-4 border-t border-white/15 pt-5">
            {skeletonItems(3).map((item) => (
              <div key={item} className="flex gap-3">
                <Skeleton className="size-4.5 rounded-full bg-white/20" />
                <SkeletonLines
                  className="flex-1"
                  lineClassName="h-3 bg-white/15"
                  widths={["w-1/2 bg-white/25", "w-full"]}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
          {skeletonItems(4).map((item) => (
            <div key={item} className="rounded-2xl border border-white/15 bg-white/[0.07] p-5">
              <div className="flex justify-between">
                <Skeleton className="size-10 rounded-xl bg-white/20" />
                <Skeleton className="h-5 w-16 rounded-full bg-white/15" />
              </div>
              <div className="mt-5 flex items-baseline justify-between gap-2">
                <Skeleton className="h-8 w-24 bg-white/25" />
                <Skeleton className="h-4 w-14 rounded-full bg-emerald-300/25" />
              </div>
              <Skeleton className="mt-3 h-4 w-2/3 bg-white/20" />
              <Skeleton className="mt-2 h-3 w-full bg-white/15" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function JourneySkeleton() {
  return (
    <section className="border-b border-slate-200/80 bg-surface-soft py-16 sm:py-20 lg:py-24">
      <div className="layout-container">
        <div className="mx-auto max-w-2xl space-y-3 text-center">
          <Skeleton className="mx-auto h-6 w-36 rounded-full" />
          <Skeleton className="mx-auto h-8 w-full max-w-xl rounded-lg" />
          <Skeleton className="mx-auto h-8 w-3/4 max-w-md rounded-lg" />
          <Skeleton className="mx-auto h-3.5 w-full max-w-lg" />
        </div>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {skeletonItems(4).map((item) => (
            <div
              key={item}
              className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 lg:p-6"
            >
              <div className="absolute inset-x-0 top-0 h-1 bg-slate-200" />
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="size-9 rounded-xl" />
              </div>
              <Skeleton className="mt-5 h-5 w-4/5" />
              <SkeletonLines className="mt-2 space-y-1.5" lineClassName="h-3" />
              <Skeleton className="mt-4 h-24 w-full rounded-xl" />
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="size-6 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function CoursesSkeleton() {
  return (
    <section className="layout-section border-b border-slate-200/80 bg-white">
      <div className="layout-container">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <SkeletonSectionHeading />
          <Skeleton className="h-7 w-28 shrink-0 rounded-full" />
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] gap-(--space-content) pt-(--space-layout)">
          {skeletonItems(6).map((item) => (
            <div
              key={item}
              className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-(--layout-card-padding) shadow-xs"
            >
              <div className="absolute inset-x-0 top-0 h-1.5 bg-slate-200" />
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="size-9 rounded-xl" />
              </div>
              <Skeleton className="mt-4 h-5 w-4/5" />
              <Skeleton className="mt-2 h-3.5 w-full" />
              <div className="mt-4 flex gap-2">
                <Skeleton className="h-6 w-24 rounded-full" />
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
              <div className="my-4 h-px bg-slate-100" />
              <Skeleton className="mb-2.5 h-3 w-32" />
              <SkeletonLines widths={["w-full", "w-full", "w-full"]} lineClassName="h-3" />
              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-5 w-20 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
