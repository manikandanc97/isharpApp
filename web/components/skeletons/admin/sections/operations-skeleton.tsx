import {
  skeletonItems,
  SkeletonLines,
} from "@/components/skeletons/skeleton-primitives";
import { Skeleton } from "@/components/ui/skeleton";
import { QuestionCardsSkeletonGrid } from "../question-card-skeleton";

export function QuestionBankSkeleton() {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      {/* Header matching QuestionBankHeader */}
      <div className="border-b border-slate-200 bg-surface-soft p-5 sm:p-7">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Skeleton className="h-5 w-32 rounded-full" />
              <Skeleton className="h-4 w-20 rounded" />
            </div>
            <Skeleton className="h-8 w-72 max-w-full rounded-lg" />
            <Skeleton className="h-3.5 w-96 max-w-full" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-9 w-32 rounded-xl bg-brand-navy/25" />
            <Skeleton className="h-9 w-24 rounded-xl" />
            <Skeleton className="h-9 w-28 rounded-xl" />
            <Skeleton className="h-9 w-28 rounded-xl" />
          </div>
        </div>

        {/* 3-column metrics strip */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {skeletonItems(3).map((item) => (
            <div
              key={item}
              className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-4 py-3"
            >
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-6 w-12 rounded-md" />
            </div>
          ))}
        </div>
      </div>

      {/* Body matching QuestionBankManager */}
      <div className="space-y-5 bg-surface-soft p-5 sm:p-7">
        {/* 3 Subject Cards */}
        <div className="grid gap-3 md:grid-cols-3">
          {skeletonItems(3).map((sub) => (
            <div
              key={sub}
              className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
            >
              <div className="flex items-center gap-3">
                <Skeleton className="size-10 rounded-xl" />
                <SkeletonLines widths={["w-24", "w-32"]} />
              </div>
              <Skeleton className="h-6 w-12 rounded-full" />
            </div>
          ))}
        </div>

        {/* Filter Bar (lg:grid-cols-5, search spans 2) */}
        <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-5">
          <Skeleton className="h-9 w-full rounded-lg sm:col-span-2 lg:col-span-2" />
          <Skeleton className="h-9 w-full rounded-lg" />
          <Skeleton className="h-9 w-full rounded-lg" />
          <Skeleton className="h-9 w-full rounded-lg" />
        </div>

        {/* Bulk Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Skeleton className="size-4 rounded" />
            <Skeleton className="h-3.5 w-32" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-24 rounded-lg" />
            <Skeleton className="h-8 w-20 rounded-lg" />
          </div>
        </div>

        {/* Default List Layout */}
        <QuestionCardsSkeletonGrid count={4} layoutMode="list" />
      </div>
    </section>
  );
}

export function TestSeriesSkeleton() {
  return (
    <div className="space-y-4">
      {/* Header matching TestSeriesSection */}
      <div className="space-y-1.5">
        <Skeleton className="h-3 w-40 bg-blue-100/80" />
        <Skeleton className="h-7 w-40 rounded-lg" />
        <Skeleton className="h-3.5 w-96 max-w-full" />
      </div>

      {/* 2 Underline Tabs */}
      <div className="flex items-center gap-6 border-b border-slate-200 pb-2.5">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-4 w-36" />
      </div>

      {/* Split Layout: Left TestsTable + Right CategoryPanel */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <section className="min-w-0 flex-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-5 w-10 rounded-full" />
            </div>
            <Skeleton className="h-8 w-28 rounded-xl bg-brand-blue/30" />
          </div>
          <div className="flex flex-col gap-2.5 border-b border-slate-100 bg-slate-50/40 px-4 py-2.5 md:flex-row">
            <Skeleton className="h-8 min-w-44 flex-1 rounded-md" />
            <Skeleton className="h-8 w-32 rounded-md" />
            <Skeleton className="h-8 w-28 rounded-md" />
          </div>
          <div className="grid grid-cols-[1.6fr_1fr_.8fr_.5fr] gap-4 border-b border-slate-200 bg-slate-50/70 px-5 py-2.5">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-16" />
            <Skeleton className="ml-auto h-3 w-14" />
          </div>
          <div className="divide-y divide-slate-100">
            {skeletonItems(5).map((item) => (
              <div
                key={item}
                className="grid grid-cols-[1.6fr_1fr_.8fr_.5fr] items-center gap-4 px-5 py-4"
              >
                <SkeletonLines widths={["w-44", "w-28"]} />
                <Skeleton className="h-5 w-24 rounded-full" />
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="ml-auto size-7 rounded-lg" />
              </div>
            ))}
          </div>
          <div className="flex justify-between border-t border-slate-200 px-5 py-3">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-8 w-36 rounded-lg" />
          </div>
        </section>

        <aside className="w-full shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:w-72 xl:w-80">
          <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-3">
            <div className="flex items-center gap-2">
              <Skeleton className="size-4 rounded" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-6 rounded-full" />
            </div>
            <Skeleton className="h-7 w-14 rounded-lg bg-brand-blue/25" />
          </div>
          <div className="border-b border-slate-100 bg-slate-50/40 px-3 py-2">
            <Skeleton className="h-8 w-full rounded-md" />
          </div>
          <div className="space-y-1.5 p-2">
            {skeletonItems(6).map((item) => (
              <div
                key={item}
                className="flex items-center justify-between rounded-xl px-2.5 py-2"
              >
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-10" />
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}

export function ResultsSkeleton() {
  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-2">
            <Skeleton className="h-3.5 w-40 bg-blue-100/80" />
            <Skeleton className="h-7 w-64 rounded-lg" />
            <Skeleton className="h-3.5 w-80 max-w-full" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-8 w-20 rounded-full" />
            <Skeleton className="h-8 w-28 rounded-full" />
            <Skeleton className="h-8 w-28 rounded-full" />
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4.5 shadow-xs"
            >
              <div className="flex items-start justify-between">
                <div className="space-y-2">
                  <Skeleton className="h-3 w-28" />
                  <Skeleton className="h-7 w-20" />
                </div>
                <Skeleton className="size-9 rounded-xl" />
              </div>
              <Skeleton className="mt-3 h-3 w-32" />
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <Skeleton className="h-5 w-20 rounded-md" />
              <Skeleton className="h-3.5 w-14" />
            </div>
            <div className="flex items-baseline justify-between">
              <Skeleton className="h-7 w-16" />
              <Skeleton className="h-4 w-16" />
            </div>
            <Skeleton className="h-2 w-full rounded-full" />
          </div>
        ))}
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="flex flex-col gap-4 border-b border-slate-200 bg-surface-soft p-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
          <div className="space-y-1.5">
            <Skeleton className="h-5 w-56 rounded" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Skeleton className="h-9 w-48 rounded-xl" />
            <Skeleton className="h-9 w-56 rounded-xl" />
          </div>
        </div>
        <div className="grid grid-cols-[3rem_1.5fr_5.5rem_1.2fr_5.5rem_5rem_5.5rem_1fr_5rem] gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3">
          {["w-8", "w-24", "w-16", "w-20", "w-16", "w-14", "w-16", "w-24", "w-14"].map(
            (width, index) => (
              <Skeleton
                key={index}
                className={`h-3 ${width} ${index >= 4 ? "hidden lg:block" : ""}`}
              />
            ),
          )}
        </div>
        <div className="divide-y divide-slate-100">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="grid grid-cols-[3rem_1.5fr_5.5rem_1.2fr_5.5rem_5rem_5.5rem_1fr_5rem] items-center gap-3 px-5 py-3.5"
            >
              <Skeleton className="size-7 shrink-0 rounded-full" />
              <SkeletonLines widths={["w-32", "w-20"]} />
              <Skeleton className="h-5 w-16 rounded-md" />
              <Skeleton className="h-4 w-28" />
              <Skeleton className="hidden h-4 w-16 lg:block" />
              <Skeleton className="hidden h-5 w-14 rounded-full lg:block" />
              <Skeleton className="hidden h-4 w-14 lg:block" />
              <Skeleton className="hidden h-4 w-24 lg:block" />
              <Skeleton className="hidden h-5 w-14 rounded-full lg:block" />
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/50 px-5 py-3">
          <Skeleton className="h-3 w-36" />
          <Skeleton className="h-8 w-36 rounded-lg" />
        </div>
      </section>

      {/* Chapter-Wise Accuracy Insights */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="mb-4 space-y-1.5">
          <Skeleton className="h-5 w-64" />
          <Skeleton className="h-3 w-72 max-w-full" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4"
            >
              <div className="flex justify-between">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-3 w-20" />
              </div>
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-3 w-full" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
