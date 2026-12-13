import { Skeleton, SkeletonStatus } from "@/components/ui/skeleton";
import { BrandLogo } from "@/components/brand-logo";

export function DemoTestOtpSkeleton() {
  return (
    <SkeletonStatus
      label="Loading demo test verification"
      className="flex min-h-screen w-full flex-col bg-slate-50 font-sans text-slate-900 select-none antialiased"
    >
      <header className="sticky top-0 z-40 shrink-0 border-b border-slate-200 bg-white/95 px-4 py-3 shadow-xs backdrop-blur-md sm:px-8">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogo priority className="h-8 sm:h-9 w-auto" />
            <span className="hidden sm:block h-5 w-px bg-slate-200" />
            <Skeleton className="h-5 w-28 rounded-full" />
          </div>
          <Skeleton className="h-9 w-32 rounded-full" />
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-card space-y-4">
          <div className="flex items-start gap-3">
            <Skeleton className="size-10 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-3.5 w-full" />
            </div>
          </div>
          <div className="space-y-2">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-11 w-full rounded-xl" />
          </div>
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Skeleton className="h-9 w-20 rounded-full" />
            <Skeleton className="h-9 w-full rounded-full bg-brand-red/30 sm:w-28" />
          </div>
        </div>
      </main>
    </SkeletonStatus>
  );
}

function DemoLobbyGridSkeleton({ inDialog = false }: { inDialog?: boolean }) {
  return (
    <div
      className={`grid grid-cols-1 items-start lg:grid-cols-12 ${
        inDialog ? "gap-6" : "gap-5"
      }`}
    >
      {/* Left Column: 3 stacked selector cards */}
      <div className="space-y-4 lg:col-span-7">
        {/* 1. Subject Selector */}
        <div className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-4 w-20 rounded-full" />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5"
              >
                <div className="flex items-center justify-between">
                  <Skeleton className="size-8 rounded-xl" />
                  <Skeleton className="h-4 w-12 rounded-full" />
                </div>
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-3 w-28" />
              </div>
            ))}
          </div>
        </div>

        {/* 2. Language Selector */}
        <div className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
          <Skeleton className="mb-3 h-4 w-32" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5"
              >
                <Skeleton className="size-8 shrink-0 rounded-xl" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-3 w-32" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 3. Duration Selector */}
        <div className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
          <Skeleton className="mb-3 h-4 w-32" />
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5"
              >
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-3 w-24" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right Column: Summary Card */}
      <div
        className={`space-y-4 rounded-3xl border border-slate-200/90 p-5 shadow-xs sm:p-6 lg:col-span-5 ${
          inDialog ? "bg-slate-50/80" : "bg-white"
        }`}
      >
        <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3.5">
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-5 w-40" />
          </div>
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-5 w-14" />
          </div>
          <div className="space-y-1.5 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-5 w-20" />
          </div>
        </div>

        <Skeleton className="h-14 w-full rounded-2xl" />
        <Skeleton className="h-20 w-full rounded-2xl bg-emerald-50/80" />

        <div className="space-y-2.5 pt-1">
          <Skeleton className="h-11 w-full rounded-full bg-brand-red/30" />
          <Skeleton className="h-10 w-full rounded-full" />
        </div>
      </div>
    </div>
  );
}

export function DemoTestScreenSkeleton() {
  return (
    <SkeletonStatus
      label="Loading demo test lobby"
      className="flex min-h-screen w-full flex-col bg-slate-50 font-sans text-slate-900 select-none antialiased"
    >
      {/* Top Header */}
      <header className="sticky top-0 z-40 shrink-0 border-b border-slate-200 bg-white/95 px-4 py-3 shadow-xs backdrop-blur-md sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogo priority className="h-8 w-auto sm:h-9" />
            <span className="hidden h-5 w-px bg-slate-200 sm:block" />
            <Skeleton className="h-5 w-32 rounded-full" />
            <Skeleton className="hidden h-4 w-48 rounded md:block" />
          </div>
          <Skeleton className="h-7 w-28 rounded-full" />
        </div>
      </header>

      {/* Main Lobby Container */}
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-4 p-4 sm:p-5 lg:p-6">
        <DemoLobbyGridSkeleton />
      </main>
    </SkeletonStatus>
  );
}

export function DemoTestDialogSkeleton() {
  return (
    <div className="flex h-full max-h-[92vh] flex-col overflow-y-auto" aria-busy="true">
      {/* Header Strip */}
      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-6 py-4 sm:px-8">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-brand-red" />
            <Skeleton className="h-4 w-28 rounded-full" />
            <Skeleton className="h-3.5 w-36 rounded" />
          </div>
          <Skeleton className="h-6 w-64 rounded-lg" />
        </div>
        <Skeleton className="size-8 shrink-0 rounded-full" />
      </div>

      {/* Body */}
      <div className="p-6 sm:p-8">
        <DemoLobbyGridSkeleton inDialog />
      </div>
    </div>
  );
}
