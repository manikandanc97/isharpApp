import { BrandLogo } from "@/components/brand-logo";
import { skeletonItems } from "@/components/skeletons/skeleton-primitives";
import { Skeleton, SkeletonStatus } from "@/components/ui/skeleton";

type AuthSkeletonType = "login" | "register" | "admin";

function HeaderSkeleton({ type }: { type: AuthSkeletonType }) {
  const isRegister = type === "register";
  return (
    <header className="sticky top-0 z-50 shrink-0 border-b border-slate-200/80 bg-white/85 shadow-xs backdrop-blur-xl">
      {isRegister && (
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-brand-red"
          aria-hidden="true"
        />
      )}
      <div className="layout-container flex h-(--layout-site-header-height) items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 sm:gap-4">
          <BrandLogo priority className="h-8.5 w-auto sm:h-9.5" />
          {!isRegister && (
            <>
              <span className="hidden h-5 w-px bg-slate-200 sm:block" />
              <Skeleton className="hidden h-7 w-44 rounded-full lg:block" />
            </>
          )}
        </div>
        <div className="flex items-center gap-2.5">
          <Skeleton className="hidden h-4 w-24 rounded-full sm:block" />
          <span className="hidden h-3.5 w-px bg-slate-200 sm:block" />
          <Skeleton
            className={`h-7 rounded-full ${type === "login" ? "w-25" : "w-23"}`}
          />
        </div>
      </div>
    </header>
  );
}

function PresentationSkeleton({ type }: { type: AuthSkeletonType }) {
  const isRegister = type === "register";
  const isAdmin = type === "admin";

  return (
    <section className="flex flex-col justify-center lg:col-span-6 xl:col-span-7">
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton
          className={`h-6 w-40 rounded-full ${isRegister ? "bg-rose-100/80" : ""}`}
        />
        {!isRegister && (
          <Skeleton
            className={`h-6 w-36 rounded-full ${
              isAdmin ? "bg-emerald-100/80" : "bg-blue-100/80"
            }`}
          />
        )}
      </div>
      <div className="mt-3 space-y-2">
        <Skeleton className="h-8 w-11/12 rounded-lg sm:h-9" />
        <Skeleton className="h-8 w-3/5 rounded-lg sm:h-9" />
      </div>
      <div className="mt-3 space-y-2">
        <Skeleton className="h-3.5 w-full max-w-xl" />
        <Skeleton className="h-3.5 w-4/5 max-w-lg" />
      </div>

      {isRegister ? (
        <div className="mt-6 max-w-xl space-y-3">
          {skeletonItems(3).map((index) => (
            <div
              key={index}
              className="flex items-start gap-3.5 rounded-2xl border border-slate-200/90 bg-white/90 p-3.5 shadow-2xs sm:p-4"
            >
              <Skeleton className="size-6 shrink-0 rounded-full bg-slate-100" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-2/5" />
                <Skeleton className="h-3 w-4/5" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div
          className={`mt-4 ${
            isAdmin
              ? "grid grid-cols-1 gap-2.5 sm:grid-cols-3"
              : "max-w-xl space-y-2"
          }`}
        >
          {skeletonItems(3).map((index) => (
            <div
              key={index}
              className={`rounded-xl border border-slate-200/90 bg-white/90 shadow-2xs ${
                isAdmin ? "p-3" : "flex items-center gap-3 px-3 py-2"
              }`}
            >
              <Skeleton className="size-7.5 shrink-0 rounded-lg bg-slate-100" />
              <div className={isAdmin ? "mt-2 space-y-2" : "min-w-0 flex-1 space-y-1.5"}>
                <Skeleton className={`h-3.5 ${isAdmin ? "w-4/5" : "w-2/5"}`} />
                <Skeleton className={`h-3 ${isAdmin ? "w-full" : "w-4/5"}`} />
              </div>
            </div>
          ))}
        </div>
      )}

      {!isRegister && !isAdmin && (
        <div className="mt-4 max-w-xl rounded-3xl border border-rose-200/80 bg-rose-50/40 p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-5 w-24 rounded-full bg-rose-200/70" />
            <Skeleton className="h-5 w-28 rounded-full bg-white/80" />
          </div>
          <Skeleton className="mt-3 h-5 w-3/5 bg-rose-200/60" />
          <Skeleton className="mt-2 h-3 w-full bg-rose-200/50" />
          <div className="mt-3 grid grid-cols-3 gap-2">
            {skeletonItems(3).map((item) => (
              <Skeleton key={item} className="h-10 rounded-xl bg-white/80" />
            ))}
          </div>
          <Skeleton className="mt-3 h-9 w-40 rounded-full bg-brand-red/30" />
        </div>
      )}

      {isRegister ? (
        <div className="mt-5 max-w-xl rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <Skeleton className="h-3 w-4/5 bg-amber-100" />
          <Skeleton className="mt-2 h-3 w-3/5 bg-amber-100" />
        </div>
      ) : isAdmin ? (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Skeleton className="h-3 w-36" />
          <Skeleton className="h-3 w-36" />
          <Skeleton className="h-3 w-32" />
        </div>
      ) : (
        <div className="mt-4 flex max-w-md items-center gap-3 rounded-xl border border-slate-200 bg-white/80 px-3.5 py-2">
          <div className="flex -space-x-1.5">
            {skeletonItems(3).map((item) => (
              <Skeleton key={item} className="size-7 rounded-full ring-2 ring-white" />
            ))}
          </div>
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-full" />
          </div>
        </div>
      )}
    </section>
  );
}

function FieldSkeleton() {
  return (
    <div>
      <Skeleton className="mb-1 h-3 w-24" />
      <Skeleton className="h-10.5 w-full rounded-xl" />
    </div>
  );
}

export function AuthFormSkeleton({ type }: { type: AuthSkeletonType }) {
  const isRegister = type === "register";
  const isAdmin = type === "admin";

  const cardContent = (
    <div
      className={`w-full rounded-2xl border border-slate-200/90 bg-white p-4.5 shadow-card sm:p-5.5 lg:p-6 ${
        isRegister ? "" : "max-w-sm sm:max-w-md"
      }`}
    >
      {isRegister ? (
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="mt-2 h-6 w-3/5" />
            <Skeleton className="mt-2 h-3 w-4/5" />
          </div>
          <Skeleton className="size-10 shrink-0 rounded-xl bg-blue-50" />
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <Skeleton
              className={`h-6 w-32 rounded-full ${
                isAdmin ? "bg-slate-100" : "bg-rose-100/80"
              }`}
            />
            {isAdmin ? (
              <Skeleton className="h-5 w-24 rounded-full bg-emerald-100/80" />
            ) : (
              <Skeleton className="size-2 rounded-full bg-emerald-300" />
            )}
          </div>
          <Skeleton className="mt-3 h-6 w-3/5" />
          <Skeleton className="mt-2 h-3 w-4/5" />
        </>
      )}

      {isRegister && (
        <>
          <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50/40 p-2.5">
            <Skeleton className="h-10.5 w-full rounded-full bg-white" />
            <Skeleton className="mx-auto mt-2 h-3 w-3/5" />
          </div>
          <div className="my-3 flex items-center gap-3">
            <span className="h-px flex-1 bg-slate-200" />
            <Skeleton className="h-3 w-20" />
            <span className="h-px flex-1 bg-slate-200" />
          </div>
        </>
      )}

      <div className="mt-4 space-y-3">
        {skeletonItems(isRegister ? 3 : 2).map((index) => (
          <FieldSkeleton key={index} />
        ))}
      </div>

      {!isRegister && (
        <div className="mt-3 flex items-center justify-between">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-3 w-24" />
        </div>
      )}

      <Skeleton
        className={`mt-4 w-full rounded-full bg-brand-red/35 ${
          isRegister ? "h-11" : "h-10.5"
        }`}
      />

      {isRegister ? (
        <Skeleton className="mt-4 h-12 w-full rounded-xl bg-slate-100" />
      ) : isAdmin ? (
        <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
          <Skeleton className="mx-auto h-3.5 w-52" />
          <Skeleton className="mx-auto h-3 w-44" />
        </div>
      ) : (
        <>
          <div className="my-3 flex items-center gap-3">
            <span className="h-px flex-1 bg-slate-200" />
            <Skeleton className="h-3 w-8" />
            <span className="h-px flex-1 bg-slate-200" />
          </div>
          <Skeleton className="h-10.5 w-full rounded-full" />
          <div className="mt-3.5 rounded-2xl border border-rose-200/90 bg-rose-50/50 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-4 w-32 bg-rose-200/70" />
              <Skeleton className="h-4 w-16 rounded-full bg-rose-200/80" />
            </div>
            <Skeleton className="mt-2 h-3 w-full bg-rose-200/60" />
          </div>
          <div className="mt-3.5 space-y-2 border-t border-slate-100 pt-3">
            <Skeleton className="mx-auto h-3.5 w-48" />
            <Skeleton className="mx-auto h-3 w-40" />
          </div>
        </>
      )}
    </div>
  );

  if (isRegister) {
    return <section className="lg:col-span-6 xl:col-span-5">{cardContent}</section>;
  }

  if (isAdmin) {
    return (
      <section className="flex justify-center lg:col-span-6 xl:col-span-5">
        {cardContent}
      </section>
    );
  }

  return (
    <div className="flex w-full min-w-0 flex-col items-center lg:col-span-6 lg:items-end xl:col-span-5">
      {cardContent}
    </div>
  );
}

export function AuthLayoutSkeleton({ type = "login" }: { type?: AuthSkeletonType }) {
  const isRegister = type === "register";
  return (
    <SkeletonStatus
      label={`Loading ${type} page`}
      className="flex min-h-svh flex-col bg-slate-50/70 font-sans text-slate-900"
    >
      <HeaderSkeleton type={type} />
      <main className="relative flex min-h-0 flex-1 items-center py-5 sm:py-6 lg:py-7">
        <div
          className={`layout-container relative grid grid-cols-[minmax(0,1fr)] gap-(--space-layout) lg:grid-cols-12 ${
            isRegister
              ? "gap-8 lg:items-start"
              : "items-center lg:gap-10 xl:gap-14"
          }`}
        >
          <PresentationSkeleton type={type} />
          <AuthFormSkeleton type={type} />
        </div>
      </main>
    </SkeletonStatus>
  );
}
