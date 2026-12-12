import { skeletonItems, SkeletonLines } from "@/components/skeletons/skeleton-primitives";
import { Skeleton } from "@/components/ui/skeleton";

function PanelHeader({ action = false }: { action?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <SkeletonLines
        widths={["w-44", "w-64 max-w-full"]}
        lineClassName="first:h-5 last:h-3"
      />
      {action && <Skeleton className="h-8 w-24 rounded-lg" />}
    </div>
  );
}

export function OverviewSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1.5">
        <Skeleton className="h-3 w-32 bg-blue-100/80" />
        <Skeleton className="h-7 w-36 rounded-lg" />
        <Skeleton className="h-3.5 w-80 max-w-full" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {skeletonItems(4).map((item) => (
          <div
            key={item}
            className="rounded-2xl border border-slate-200/80 bg-white p-4.5 shadow-xs sm:p-5"
          >
            <div className="flex items-start justify-between">
              <SkeletonLines
                widths={["w-28", "w-14"]}
                lineClassName="first:h-3 last:h-7"
              />
              <Skeleton className="size-9 rounded-xl bg-slate-100" />
            </div>
            <div className="mt-4 flex items-center gap-2">
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 xl:col-span-7">
          <PanelHeader action />
          <div className="mt-5 space-y-3">
            {skeletonItems(4).map((item) => (
              <div
                key={item}
                className="flex items-center gap-3 rounded-xl border border-slate-100 p-3"
              >
                <Skeleton className="size-10 rounded-full bg-rose-100/70" />
                <SkeletonLines className="flex-1" widths={["w-2/5", "w-1/3"]} />
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 xl:col-span-5">
          <PanelHeader />
          <div className="mt-5 space-y-3">
            {skeletonItems(3).map((item) => (
              <div
                key={item}
                className="flex items-center gap-3 rounded-xl border border-slate-100 p-4"
              >
                <Skeleton className="size-10 rounded-xl" />
                <SkeletonLines className="flex-1" widths={["w-2/3", "w-4/5"]} />
                <Skeleton className="size-5" />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function StudentRowSkeleton() {
  return (
    <div className="grid grid-cols-[1.5fr_.8fr_.65fr_.9fr_.8fr_.8fr_.7fr] items-center gap-4 px-4 py-3.5">
      <div className="flex items-center gap-3">
        <Skeleton className="size-9 rounded-full bg-rose-100/70" />
        <SkeletonLines widths={["w-32", "w-24"]} />
      </div>
      <Skeleton className="h-3.5 w-20" />
      <Skeleton className="h-5 w-16" />
      <Skeleton className="h-5 w-20 rounded-full" />
      <Skeleton className="h-5 w-16 rounded-full" />
      <Skeleton className="h-5 w-14 rounded-full" />
      <Skeleton className="ml-auto h-7 w-16 rounded-full" />
    </div>
  );
}

export function StudentsSkeleton() {
  const columns = ["w-16", "w-20", "w-12", "w-20", "w-18", "w-14", "w-16"];

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <SkeletonLines
          widths={["w-40", "w-96 max-w-full"]}
          lineClassName="first:h-5 last:h-3"
        />
        <Skeleton className="h-9 w-44 rounded-full bg-brand-red/30" />
      </div>
      <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Skeleton className="h-10 w-full max-w-md rounded-xl" />
        <Skeleton className="h-3.5 w-40" />
      </div>
      <div className="mt-4 flex gap-2">
        {["w-24", "w-18", "w-20"].map((width) => (
          <Skeleton key={width} className={`h-7 ${width} rounded-full`} />
        ))}
      </div>

      <div className="mt-5 overflow-hidden rounded-xl border border-slate-200">
        <div className="grid min-w-4xl grid-cols-[1.5fr_.8fr_.65fr_.9fr_.8fr_.8fr_.7fr] gap-4 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
          {columns.map((width, index) => (
            <Skeleton key={index} className={`h-3 ${width}`} />
          ))}
        </div>
        <div className="min-w-4xl divide-y divide-slate-100">
          {skeletonItems(5).map((row) => (
            <StudentRowSkeleton key={row} />
          ))}
        </div>
      </div>
      <div className="mt-4 flex justify-between">
        <Skeleton className="h-3 w-36" />
        <Skeleton className="h-8 w-40 rounded-lg" />
      </div>
    </section>
  );
}

export function CoursesSkeleton() {
  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Course Header Card */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-64 bg-indigo-100/80" />
          <div className="flex flex-wrap items-center gap-2.5">
            <Skeleton className="h-6 w-20 rounded-lg bg-indigo-100/80" />
            <Skeleton className="h-7 w-72 max-w-full rounded-lg" />
          </div>
          <Skeleton className="h-3.5 w-96 max-w-full" />
        </div>
      </div>

      {/* Curriculum Coverage Summary Cards */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {skeletonItems(4).map((item) => (
          <div
            key={item}
            className="rounded-2xl border border-slate-200 bg-white p-4.5 shadow-2xs"
          >
            <div className="flex items-center justify-between">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-5 w-12 rounded-md" />
            </div>
            <Skeleton className="mt-2.5 h-7 w-14 rounded-lg" />
            <Skeleton className="mt-2.5 h-1.5 w-full rounded-full" />
          </div>
        ))}
      </div>

      {/* 70/30 Split-Panel Layout matching CurriculumWorkspace */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-10">
        {/* Left 70%: ChapterTable */}
        <section className="order-1 min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-7">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
            <SkeletonLines widths={["w-44", "w-60 max-w-full"]} />
            <div className="flex items-center gap-2">
              <Skeleton className="h-9 w-44 rounded-lg" />
              <Skeleton className="h-9 w-32 rounded-full bg-brand-red/30" />
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {skeletonItems(5).map((row) => (
              <div
                key={row}
                className="flex items-center justify-between gap-4 px-5 py-3.5"
              >
                <div className="flex items-center gap-3">
                  <Skeleton className="size-7 rounded-lg" />
                  <SkeletonLines widths={["w-48", "w-28"]} />
                </div>
                <div className="flex items-center gap-2">
                  <Skeleton className="h-5 w-16 rounded-full" />
                  <Skeleton className="size-7 rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Right 30%: SubjectPanel */}
        <aside className="order-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <SkeletonLines widths={["w-28", "w-36"]} />
            <Skeleton className="h-8 w-24 rounded-full" />
          </div>
          <div className="mt-4 space-y-2.5">
            {skeletonItems(4).map((sub) => (
              <div
                key={sub}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5"
              >
                <SkeletonLines widths={["w-28", "w-20"]} />
                <Skeleton className="h-5 w-12 rounded-md" />
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
