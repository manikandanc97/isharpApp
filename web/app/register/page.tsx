import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { PageContainer } from "@/components/layout/layout-primitives";
import { AuthPageHeader } from "@/components/shared/auth/auth-page-header";
import { RegisterBenefitsSidebar } from "./register-benefits-sidebar";
import { RegisterForm } from "./register-form";

export default function RegisterPage() {
  return (
    <div className="flex min-h-svh flex-col bg-slate-50/70 font-sans text-slate-900 antialiased selection:bg-brand-red selection:text-white">
      <AuthPageHeader
        showTopAccent
        rightAction={
          <Link
            href="/login"
            className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-brand-blue transition hover:bg-blue-100 hover:border-blue-300"
          >
            <span>Sign In</span>
            <ArrowRight className="size-3" aria-hidden="true" />
          </Link>
        }
      />

      <main className="relative flex min-h-0 flex-1 items-center py-5 sm:py-6 lg:py-7">
        <PageContainer className="grid gap-8 lg:grid-cols-12 lg:items-start">
          <RegisterBenefitsSidebar />
          <RegisterForm />
        </PageContainer>
      </main>
    </div>
  );
}
