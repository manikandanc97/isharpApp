import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { PageContainer } from "@/components/layout/layout-primitives";

interface AuthPageHeaderProps {
  badge?: ReactNode;
  backHref?: string;
  backLabel?: string;
  rightAction?: ReactNode;
  showTopAccent?: boolean;
}

export function AuthPageHeader({
  badge,
  backHref = "/",
  backLabel = "Back to Academy",
  rightAction,
  showTopAccent = false,
}: AuthPageHeaderProps) {
  return (
    <header className="sticky top-0 z-50 shrink-0 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl shadow-xs">
      {showTopAccent && (
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-brand-red"
          aria-hidden="true"
        />
      )}
      <PageContainer className="flex h-(--layout-site-header-height) items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 sm:gap-4">
          <BrandLogo priority className="h-8.5 sm:h-9.5 w-auto" />
          {badge && (
            <>
              <span
                className="hidden h-5 w-px bg-slate-200 sm:block"
                aria-hidden="true"
              />
              {badge}
            </>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href={backHref}
            aria-label={backLabel}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 transition"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{backLabel}</span>
          </Link>
          {rightAction && (
            <>
              <span
                className="hidden h-3.5 w-px bg-slate-200 sm:block"
                aria-hidden="true"
              />
              {rightAction}
            </>
          )}
        </div>
      </PageContainer>
    </header>
  );
}
