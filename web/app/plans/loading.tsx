import { BrandLogo } from "@/components/brand-logo";
import { skeletonItems, SkeletonLines } from "@/components/skeletons/skeleton-primitives";
import { Skeleton, SkeletonStatus } from "@/components/ui/skeleton";

export default function PlansLoading() {
  return (
    <SkeletonStatus
      label="Loading student access plans"
      className="flex min-h-svh flex-col bg-slate-50/70 font-sans text-slate-900"
    >
      <header className="sticky top-0 z-50 shrink-0 border-b border-slate-200/80 bg-white/90 shadow-xs backdrop-blur-xl">
        <div className="layout-container flex h-(--layout-site-header-height) items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <BrandLogo priority className="h-9 w-auto" />
            <span className="hidden h-5 w-px bg-slate-200 sm:block" />
            <Skeleton className="hidden h-3.5 w-28 sm:block" />
          </div>
          <div className="flex items-center gap-2 sm:gap-2.5">
            <Skeleton className="hidden h-4 w-28 sm:block" />
            <span className="hidden h-4 w-px bg-slate-200 sm:block" />
            <Skeleton className="h-8.5 w-24 rounded-full" />
          </div>
        </div>
      </header>

      <main className="flex flex-1 items-center py-5 sm:py-6 lg:py-8">
        <div className="layout-container grid grid-cols-[minmax(0,1fr)] items-center gap-(--space-layout) lg:grid-cols-12 lg:gap-14">
          <section className="layout-stack lg:col-span-6 xl:col-span-7">
            <Skeleton className="h-6 w-52 rounded-full bg-emerald-100/80" />
            <div className="max-w-2xl space-y-2.5">
              <Skeleton className="h-10 w-full rounded-xl" />
              <Skeleton className="h-10 w-3/4 rounded-xl" />
            </div>
            <SkeletonLines
              className="max-w-xl"
              lineClassName="h-4"
              widths={["w-full", "w-11/12", "w-2/3"]}
            />

            <div className="max-w-xl pt-1">
              {skeletonItems(3).map((item) => (
                <div key={item} className="relative flex items-start gap-3.5 pb-5 last:pb-0">
                  {item < 2 && (
                    <span className="absolute top-8 bottom-0 left-4 w-px bg-slate-200" />
                  )}
                  <Skeleton
                    className={`size-8 shrink-0 rounded-full ${item === 2 ? "bg-amber-100/90" : ""}`}
                  />
                  <SkeletonLines
                    className="flex-1 pt-0.5"
                    lineClassName="h-3.5"
                    widths={["w-44", "w-72 max-w-full"]}
                  />
                </div>
              ))}
            </div>

            <div className="flex max-w-xl items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50/70 p-4">
              <Skeleton className="mt-0.5 size-4 shrink-0 rounded-full bg-blue-200" />
              <SkeletonLines
                className="flex-1"
                lineClassName="h-3 bg-blue-200/70"
                widths={["w-full", "w-4/5"]}
              />
            </div>
          </section>

          <section className="w-full overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-card lg:col-span-6 xl:col-span-5">
            <div className="border-b border-slate-100 px-5 py-5 sm:px-7 sm:py-6">
              <div className="flex items-start justify-between gap-4">
                <Skeleton className="size-11 rounded-2xl bg-blue-100/80" />
                <Skeleton className="h-6 w-32 rounded-full bg-amber-100/80" />
              </div>
              <Skeleton className="mt-4 h-3 w-36 bg-rose-100" />
              <Skeleton className="mt-2 h-7 w-52 rounded-lg" />
              <SkeletonLines
                className="mt-2"
                lineClassName="h-3"
                widths={["w-full", "w-5/6"]}
              />
            </div>

            <div className="space-y-(--space-content) px-5 py-5 sm:px-7 sm:py-6">
              <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-100">
                <Skeleton className="h-4 w-40" />
                <div className="mt-3 space-y-2.5">
                  {skeletonItems(3).map((item) => (
                    <div key={item} className="flex items-center gap-2">
                      <Skeleton className="size-4 shrink-0 rounded-full bg-emerald-200/80" />
                      <Skeleton className="h-3.5 w-3/4" />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Skeleton className="size-9 shrink-0 rounded-xl bg-rose-100" />
                <SkeletonLines
                  className="flex-1"
                  lineClassName="h-3.5"
                  widths={["w-36", "w-full"]}
                />
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <Skeleton className="h-11 w-full rounded-full bg-brand-red/30" />
                <Skeleton className="h-11 w-full rounded-full" />
              </div>

              <div className="border-t border-slate-100 pt-5">
                <Skeleton className="mx-auto h-3.5 w-64" />
              </div>
            </div>
          </section>
        </div>
      </main>
    </SkeletonStatus>
  );
}
