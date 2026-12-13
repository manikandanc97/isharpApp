import { BrandLogo } from "@/components/brand-logo";
import { skeletonItems, SkeletonLines } from "@/components/skeletons/skeleton-primitives";
import { Skeleton } from "@/components/ui/skeleton";

export function SiteHeaderSkeleton() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-200 bg-white shadow-xs">
      <div className="absolute inset-x-0 top-0 h-0.5 bg-brand-red" />
      <div className="layout-container flex h-(--layout-site-header-height) items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 sm:gap-4">
          <BrandLogo priority className="h-8.5 w-auto sm:h-9.5" />
          <span className="hidden h-5 w-px bg-slate-300 sm:block" />
          <Skeleton className="hidden h-7 w-52 rounded-full lg:block" />
        </div>
        <Skeleton className="h-8 w-24 rounded-full bg-brand-red/30" />
      </div>
    </header>
  );
}

function AccessCardSkeleton() {
  return (
    <div className="rounded-3xl border border-slate-200/85 bg-white p-(--layout-card-padding) shadow-card">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
        <div className="space-y-2">
          <Skeleton className="h-5 w-28 rounded-full bg-emerald-100/80" />
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-3 w-52 max-w-full" />
        </div>
        <Skeleton className="size-10.5 rounded-2xl bg-brand-red/30" />
      </div>

      <div className="mt-3.5 space-y-2.5">
        {skeletonItems(3).map((item) => (
          <div
            key={item}
            className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3 sm:p-3.5"
          >
            <Skeleton className="size-9.5 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center gap-2">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-4 w-16 rounded-full" />
              </div>
              <Skeleton className="h-3 w-4/5" />
            </div>
            <Skeleton className="size-7 shrink-0 rounded-full" />
          </div>
        ))}

        <div className="flex items-center gap-3 rounded-2xl border border-rose-200/90 bg-rose-50/50 p-3 sm:p-3.5">
          <Skeleton className="size-9.5 shrink-0 rounded-xl bg-rose-200/70" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-2">
              <Skeleton className="h-3.5 w-32 bg-rose-200/70" />
              <Skeleton className="h-4 w-14 rounded-full bg-rose-200/80" />
            </div>
            <Skeleton className="h-3 w-3/4 bg-rose-200/60" />
          </div>
          <Skeleton className="size-7 shrink-0 rounded-full bg-rose-200/70" />
        </div>
      </div>

      <div className="mt-3.5 flex justify-between border-t border-slate-100 pt-3">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-3 w-20" />
      </div>
    </div>
  );
}

export function HeroSkeleton() {
  return (
    <section className="relative flex min-h-[calc(100svh-var(--layout-site-header-height))] flex-col justify-center overflow-hidden border-b border-slate-200/90 bg-gradient-to-b from-blue-50/30 via-slate-50/60 to-white py-(--space-layout) lg:py-0">
      <div className="layout-container grid grid-cols-[minmax(0,1fr)] items-center gap-(--space-layout) lg:grid-cols-12 lg:gap-14">
        <div className="flex flex-col gap-(--space-layout) lg:col-span-7">
          <Skeleton className="h-7 w-72 max-w-full rounded-full" />
          <SkeletonLines
            className="space-y-2.5"
            lineClassName="h-10 max-w-xl rounded-xl"
            widths={["w-full", "w-4/5 bg-rose-200/65"]}
          />
          <SkeletonLines
            className="max-w-xl"
            lineClassName="h-4"
            widths={["w-full", "w-11/12", "w-3/4"]}
          />

          <div className="flex flex-wrap gap-x-6 gap-y-2.5">
            {["w-28", "w-36", "w-32"].map((width) => (
              <div key={width} className="flex items-center gap-2">
                <Skeleton className="size-4.5 rounded-full bg-emerald-200/80" />
                <Skeleton className={`h-4 ${width}`} />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3.5">
            <Skeleton className="h-10 w-40 rounded-full bg-brand-red/35" />
            <Skeleton className="h-10 w-36 rounded-full" />
          </div>
          <div className="flex max-w-xl flex-wrap gap-5 border-t border-slate-200/80 pt-4">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-4 w-40" />
          </div>
        </div>

        <div className="lg:col-span-5">
          <AccessCardSkeleton />
        </div>
      </div>

      <div className="mt-6 hidden items-center justify-center lg:flex">
        <Skeleton className="h-4 w-32 rounded-full" />
      </div>
    </section>
  );
}

export function FooterSkeleton() {
  return (
    <footer className="relative overflow-hidden border-t border-slate-200/90 bg-surface-subtle text-slate-700">
      <div className="border-b border-blue-900/30 bg-gradient-to-r from-[#141b4e] via-brand-blue to-[#141b4e]">
        <div className="layout-container flex flex-col items-center justify-between gap-4 py-3.5 md:flex-row">
          <div className="flex items-center gap-3">
            <Skeleton className="size-8.5 shrink-0 rounded-xl bg-white/15" />
            <div className="space-y-1.5">
              <Skeleton className="h-3.5 w-72 max-w-[65vw] bg-white/25" />
              <Skeleton className="h-3 w-40 bg-white/15" />
            </div>
          </div>
          <Skeleton className="h-7 w-56 rounded-full bg-white/15" />
        </div>
      </div>
      <div className="layout-container py-(--space-layout)">
        <div className="flex flex-col gap-(--space-section)">
          <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-4 lg:col-span-2">
              <Skeleton className="h-10 w-32 rounded-lg" />
              <SkeletonLines
                lineClassName="h-3"
                widths={["w-full max-w-sm", "w-4/5 max-w-xs", "w-3/5 max-w-xs"]}
              />
              <div className="space-y-2.5 pt-1">
                <Skeleton className="h-3.5 w-60" />
                <Skeleton className="h-3.5 w-48" />
                <Skeleton className="h-3.5 w-72 max-w-full" />
              </div>
              <div className="flex flex-wrap gap-2 border-t border-slate-200/90 pt-3">
                <Skeleton className="h-6 w-24 rounded-full bg-white" />
                <Skeleton className="h-6 w-28 rounded-full bg-white" />
                <Skeleton className="h-6 w-24 rounded-full bg-white" />
              </div>
            </div>
            {skeletonItems(3).map((column) => (
              <div key={column} className="space-y-3">
                <Skeleton className="h-3.5 w-28" />
                <div className="space-y-2">
                  {skeletonItems(5).map((item) => (
                    <Skeleton key={item} className="h-3 w-32" />
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col items-start justify-between gap-3 border-t border-slate-200/90 pt-6 sm:flex-row sm:items-center">
            <Skeleton className="h-3 w-72 max-w-full" />
            <div className="flex flex-wrap items-center gap-4">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-5 w-28 rounded-full" />
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
