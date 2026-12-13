import { Skeleton, SkeletonStatus } from "@/components/ui/skeleton";

export function ExamRunnerSkeleton() {
  return (
    <SkeletonStatus
      label="Loading examination"
      className="flex flex-col h-screen w-full bg-slate-100 font-sans text-slate-900 select-none overflow-hidden"
    >
      {/* 01. EXAMINATION TOP CONTROL BAR */}
      <header className="z-20 flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-3 py-2 shadow-2xs sm:px-6 sm:py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <Skeleton className="h-7 w-24 shrink-0 rounded-lg sm:h-8 sm:w-28" />
          <span className="hidden h-5 w-px bg-slate-200 md:block" />
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5">
              <Skeleton className="h-4 w-16 rounded-full" />
              <Skeleton className="hidden h-4 w-20 rounded-full lg:block" />
            </div>
            <Skeleton className="h-4 w-32 sm:w-48" />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {/* Autosave status pill */}
          <Skeleton className="hidden h-7 w-28 rounded-full xl:block" />
          {/* Timer pill */}
          <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5">
            <Skeleton className="size-4 rounded-full" />
            <Skeleton className="h-4 w-14 rounded" />
          </div>
          {/* Language selector */}
          <Skeleton className="h-8 w-20 rounded-full bg-slate-100" />
          {/* Fullscreen button */}
          <Skeleton className="hidden size-8 rounded-full sm:block" />
          {/* Mobile Palette button */}
          <Skeleton className="size-8 rounded-full md:hidden" />
          {/* Exit button */}
          <Skeleton className="h-8 w-16 rounded-full" />
        </div>
      </header>

      {/* 02. SUBJECT SECTION TABS */}
      <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2">
        <Skeleton className="h-7 w-28 shrink-0 rounded-full bg-slate-200" />
        <Skeleton className="h-7 w-24 shrink-0 rounded-full bg-slate-100" />
        <Skeleton className="h-7 w-24 shrink-0 rounded-full bg-slate-100" />
        <Skeleton className="h-7 w-24 shrink-0 rounded-full bg-slate-100" />
      </div>

      {/* 03. MAIN BODY */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Question Area */}
        <main className="flex min-w-0 flex-1 flex-col justify-between overflow-y-auto bg-white p-4 sm:p-6 lg:p-8">
          <div>
            {/* Question Sub-header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <Skeleton className="h-5 w-24 rounded" />
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="hidden h-5 w-24 rounded-full sm:block" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="h-5 w-14 rounded-full bg-emerald-100/80" />
                <Skeleton className="h-5 w-14 rounded-full bg-rose-100/80" />
              </div>
            </div>

            {/* Question Text & Options */}
            <div className="mt-5 space-y-2.5">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-11/12" />
              <Skeleton className="h-4 w-4/5 opacity-75" />
            </div>

            {/* 4 Options */}
            <div className="mt-4 space-y-2.5">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5 sm:p-4"
                >
                  <Skeleton className="size-6 shrink-0 rounded-lg" />
                  <Skeleton className="h-4 flex-1" />
                </div>
              ))}
            </div>
          </div>

          {/* Bottom Action Footer (ExamQuestionNavFooter) */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <Skeleton className="h-9 w-28 rounded-full sm:h-8" />
              <Skeleton className="h-9 w-40 rounded-full sm:h-8" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-9 w-24 rounded-full sm:h-8" />
              <Skeleton className="h-9 w-32 rounded-full bg-brand-blue/30 sm:h-8" />
            </div>
          </div>
        </main>

        {/* Right Palette (Desktop) */}
        <aside className="hidden w-72 shrink-0 flex-col border-l border-slate-200 bg-white md:flex lg:w-80">
          {/* Header & Legend */}
          <div className="space-y-2.5 border-b border-slate-200 bg-slate-50/60 p-3 sm:p-4">
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-24 rounded-full" />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {[1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className={`flex items-center gap-1.5 ${i === 5 ? "col-span-2" : ""}`}
                >
                  <Skeleton className="size-5 shrink-0 rounded" />
                  <Skeleton className="h-3 w-20" />
                </div>
              ))}
            </div>
          </div>

          {/* Numbered Palette Grid */}
          <div className="flex-1 overflow-hidden p-3 sm:p-4">
            <div className="grid grid-cols-5 gap-2">
              {Array.from({ length: 30 }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-full rounded-lg" />
              ))}
            </div>
          </div>

          {/* Submit Footer */}
          <div className="border-t border-slate-200 bg-slate-50 p-3 sm:p-4">
            <Skeleton className="h-10 w-full rounded-full bg-brand-red/30" />
          </div>
        </aside>
      </div>
    </SkeletonStatus>
  );
}
