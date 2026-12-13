import { skeletonItems, SkeletonLines } from "@/components/skeletons/skeleton-primitives";
import { Skeleton } from "@/components/ui/skeleton";

export function AuditLogsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1.5">
          <Skeleton className="h-3 w-36 bg-blue-100/80" />
          <Skeleton className="h-7 w-44 rounded-lg" />
          <Skeleton className="h-3 w-64 max-w-full" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-24 rounded-full" />
          <Skeleton className="h-8 w-28 rounded-full" />
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-200 bg-surface-soft px-5 py-4 sm:px-6">
          <Skeleton className="h-9 min-w-52 flex-1 rounded-lg" />
          <Skeleton className="h-9 w-36 rounded-lg" />
          <Skeleton className="h-9 w-32 rounded-lg" />
          <Skeleton className="h-9 w-32 rounded-lg" />
        </div>
        <div className="grid grid-cols-[1fr_1.1fr_.9fr_.8fr_1.4fr_5rem] gap-4 border-b border-slate-200 bg-slate-50/70 px-5 py-3">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-3 w-16" />
          <Skeleton className="hidden h-3 w-16 sm:block" />
          <Skeleton className="hidden h-3 w-20 md:block" />
          <Skeleton className="ml-auto h-3 w-14" />
        </div>
        <div className="divide-y divide-slate-100">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="grid grid-cols-[1fr_1.1fr_.9fr_.8fr_1.4fr_5rem] items-center gap-4 px-5 py-3.5"
            >
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-5 w-24 rounded-md" />
              <Skeleton className="hidden h-3.5 w-20 sm:block" />
              <Skeleton className="hidden h-3.5 w-44 md:block" />
              <Skeleton className="ml-auto h-7 w-16 rounded-lg" />
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/50 px-5 py-3.5 sm:px-6">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-8 w-36 rounded-lg" />
        </div>
      </section>
    </div>
  );
}

export function RolesSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1.5">
          <Skeleton className="h-3 w-28 bg-blue-100/80" />
          <Skeleton className="h-7 w-56 rounded-lg" />
          <Skeleton className="h-3 w-80 max-w-full" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-20 rounded-full" />
          <Skeleton className="h-8 w-28 rounded-full bg-brand-blue/30" />
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {skeletonItems(3).map((item) => (
          <div
            key={item}
            className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Skeleton className="h-6 w-24 rounded-lg bg-blue-100/80" />
                  <Skeleton className="h-5 w-12 rounded-md" />
                </div>
                <Skeleton className="h-4 w-16" />
              </div>
              <Skeleton className="mt-4 h-5 w-40" />
              <SkeletonLines className="mt-2" lineClassName="h-3" widths={["w-full", "w-4/5"]} />
              <div className="mt-5 rounded-xl border border-slate-100 bg-slate-50/70 p-4 space-y-2.5">
                <div className="flex justify-between">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-3 w-20" />
                </div>
                <Skeleton className="h-1.5 w-full rounded-full" />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <Skeleton className="h-8 w-20 rounded-lg" />
              <Skeleton className="h-8 w-8 rounded-lg" />
            </div>
          </div>
        ))}
      </div>

      {/* RolePermissionsMatrix */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="space-y-1.5 border-b border-slate-200 bg-slate-50/50 p-5 sm:px-7">
          <Skeleton className="h-5 w-52" />
          <Skeleton className="h-3 w-72 max-w-full" />
        </div>
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 bg-slate-50/70 px-6 py-3">
          <Skeleton className="h-3 w-32" />
          <div className="flex gap-4">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-3 w-16" />
          </div>
        </div>
        <div className="divide-y divide-slate-100">
          {skeletonItems(10).map((row) => (
            <div key={row} className="flex items-center justify-between gap-4 px-6 py-3.5">
              <Skeleton className="h-4 w-40" />
              <div className="flex gap-4">
                <Skeleton className="h-5 w-16 rounded-md" />
                <Skeleton className="h-5 w-16 rounded-md" />
                <Skeleton className="h-5 w-16 rounded-md" />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function SettingsSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1.5">
          <Skeleton className="h-3 w-36 bg-blue-100/80" />
          <Skeleton className="h-7 w-32 rounded-lg" />
          <Skeleton className="h-3 w-72 max-w-full" />
        </div>
        <Skeleton className="h-9 w-32 rounded-full border border-slate-200" />
      </div>

      {/* Academy Branding & Contact */}
      <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-52" />
          <Skeleton className="h-3 w-72 max-w-full" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {skeletonItems(4).map((i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3 w-32" />
              <Skeleton className="h-10 w-full rounded-lg" />
            </div>
          ))}
          <div className="space-y-1.5 sm:col-span-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-10 w-full rounded-lg" />
          </div>
        </div>
      </section>

      {/* Examination & Marking Defaults */}
      <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-60 max-w-full" />
          <Skeleton className="h-3 w-72 max-w-full" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {skeletonItems(4).map((i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-10 w-full rounded-lg" />
            </div>
          ))}
        </div>
      </section>

      {/* Result Release Policy */}
      <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-3 w-72 max-w-full" />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {skeletonItems(3).map((i) => (
            <div key={i} className="space-y-2 rounded-xl border border-slate-200 p-4">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-full" />
            </div>
          ))}
        </div>
      </section>

      {/* Examination Behavior */}
      <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-3 w-72 max-w-full" />
        </div>
        <div className="space-y-3">
          {skeletonItems(3).map((i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-4 rounded-xl border border-slate-100 p-3.5"
            >
              <SkeletonLines className="flex-1" widths={["w-48", "w-80 max-w-full"]} />
              <Skeleton className="h-6 w-11 shrink-0 rounded-full" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
