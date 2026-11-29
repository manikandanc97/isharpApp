import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { PageContainer } from "@/components/layout/layout-primitives";
import { RegisterBenefitsSidebar } from "./register-benefits-sidebar";
import { RegisterForm } from "./register-form";

export default function RegisterPage() {
  return (
    <div className="relative min-h-screen bg-linear-to-b from-slate-50 via-white to-slate-100/60">
      {/* Minimal sticky navbar — consistent with SiteHeader */}
      <header className="sticky top-0 z-50 w-full border-b border-slate-200 bg-white shadow-xs">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-brand-red"
          aria-hidden="true"
        />
        <PageContainer className="flex h-(--layout-site-header-height) items-center justify-between gap-4">
          <BrandLogo priority />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 transition-colors hover:text-brand-blue"
          >
            <ArrowLeft className="size-4" aria-hidden="true" /> Back to Home
          </Link>
        </PageContainer>
      </header>

      <PageContainer className="py-5 sm:py-6">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
          <RegisterBenefitsSidebar />
          <RegisterForm />
        </div>
      </PageContainer>
    </div>
  );
}
