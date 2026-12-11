# I-Sharp Academy — Project Agent Rules

Project-wide rules for `isharpApp`. Subdirectory rules in [api/AGENTS.md](api/AGENTS.md) and [web/AGENTS.md](web/AGENTS.md) remain in effect for their respective packages.

## Application Architecture

- **Frontend (`web/`):** Next.js 16 (React 19), port `3000`.
- **Backend (`api/`):** NestJS 12, port `4001`.
- **Database:** Supabase PostgreSQL with Prisma 7 (`@prisma/adapter-pg`).
- **Local backend port rule:** Never use port `3001` for this application's local backend. Always use port `4001` (`API_BASE_URL=http://localhost:4001`, `NEXT_PUBLIC_API_URL=http://localhost:4001`).
- **Production preservation:** Preserve production deployment configuration. Note that `PRODUCTION_DEPLOYMENT_CHECKLIST.md` references `PORT=3001` for production deployment only; do not apply port `3001` locally.

## Database Safety

- **Approved isolated test project:** `isharp-test`
- **Approved test project reference:** `kjnkfxerxkualtkmswei`
- **Production project reference (RESTRICTED):** `ldaybhncioizkwfybndt`
- Never perform test writes against production (`ldaybhncioizkwfybndt`).
- Verify database identity before every database-writing test (`npm run db:verify:test` in `api/`).
- Never expose credentials, secrets, `.env*` values, or tokens in logs, code, or responses.
- Never deploy, `git push`, or perform destructive operations without explicit user approval.
- Use synthetic/dummy data only for E2E testing.
- Never send real OTPs or real emails during testing (`ALLOW_MOCK_DEMO_OTP` / mock test flows only).

## Intelligent Skill Selection

- **Superpowers:** Use `brainstorming`, `writing-plans`, `systematic-debugging`, `test-driven-development`, `verification-before-completion`, `requesting-code-review`, and `dispatching-parallel-agents` when applicable.
- **Context7:** Use for version-specific framework documentation when its MCP tools (`resolve-library-id`, `query-docs`) are enabled; otherwise consult local package docs (`web/node_modules/next/dist/docs/`, `api/.agents/skills/prisma-*`).
- **Graphify:** Use for complex architecture and dependency analysis when beneficial (builds/queries `graphify-out/`).
- **Supabase:** Use `supabase` / `supabase-postgres-best-practices` skills and `supabase_mcp` tools **only** against the approved test project (`project_id: "kjnkfxerxkualtkmswei"`). Because the MCP token has account-wide visibility, explicitly verify `project_id` on every call and never target `ldaybhncioizkwfybndt`.
- **Modern Web Guidance:** Use `modern-web-guidance` for frontend HTML/CSS/client-JS UI tasks in `web/`.
- **Prisma 7:** Use the project-local Prisma skills in `api/.agents/skills/prisma-*` for schema, migration, and client changes.
- **Playwright:** Use Playwright (`web/playwright.config.ts`) for reproducible browser E2E testing.
- **Browser / Chrome DevTools:** Use Chrome DevTools MCP if configured, or Antigravity's `browser` subagent for targeted browser, network, console, and UI debugging.
- **Execution Mode:**
  - Use single-agent execution for simple, localized changes.
  - Use native Swarm, `run_workflow`, or parallel subagents for complex independent tasks.
  - Use independent code review for security-sensitive or complex changes.

## Multi-Agent Coordination

- Assign clear, non-overlapping responsibilities to each agent.
- Parallelize independent read-only analysis.
- Avoid concurrent edits to shared files.
- Avoid concurrent database-writing tests unless data isolation is guaranteed.
- Consolidate findings before implementation.
- Use an independent verification agent for complex fixes.
- Avoid unnecessary agents, duplicated analysis, and excessive token usage.

## Code Quality

- Fix only confirmed issues.
- Identify exact root causes before implementation.
- Preserve existing UI, functionality, and business logic unless explicitly requested.
- Avoid unnecessary refactoring, dependencies, and generated files.
- Follow existing project architecture (Next.js App Router proxies in `web/app/api/**` -> NestJS controllers/services in `api/src/**` -> Prisma 7).
- Add targeted regression tests for confirmed bugs.
- Never claim success without actual verification evidence.

## Testing and Reporting

- Always use dedicated isolated test environment commands (never load production `.env` into test processes):
  - `api/`: `npm run db:verify:test`, `npm run test`, `npm run test:e2e`, `npm run start:test`, `npm run prisma:migrate:test`, `npm run lint`, `npm run build`
  - `web/`: `npm run test`, `npm run test:e2e`, `npm run dev:test`, `npm run typecheck`, `npm run lint`, `npm run build`
- Verify production isolation before running database-writing or E2E tests.
- Run relevant TypeScript, lint, unit, integration, and browser tests after changes.
- Clearly distinguish `PASS`, `FAIL`, `BLOCKED`, and `NOT TESTED` in reports.
- Report actual test counts, confirmed defects, fixes, and remaining blockers.
- Keep final reports concise and do not generate unnecessary test report files.

## Browser Storage & Authentication Security

- **No sensitive browser storage:** Never persist passwords, access tokens, refresh tokens, JWTs, OTPs, session secrets, API secrets, database credentials, sensitive PII, or privileged application data in `localStorage`, `sessionStorage`, `IndexedDB`, `document.cookie`, Cache API, service workers, persisted client state, URL query/hash parameters, or console/error logs. Do not use encrypted `localStorage` as a workaround.
- **UI preference allowlist only:** Non-sensitive UI preferences (e.g., theme, selected tab/subject view, sidebar state) may use browser storage only through an explicit allowlist. Authoritative academic, curriculum, student, exam, payment, and business data must live in PostgreSQL.
- **Server-managed sessions:** Use server-managed authentication/session cookies with `HttpOnly`, `Secure` in production, appropriate `SameSite`, minimal scope, refresh lifecycle management, full logout invalidation, safe login redirects, CSRF protection for cookie-authenticated state-changing requests, and rate-limited login/OTP flows.
- **No client-side auth bypass:** Protected routes must enforce server-side session verification before rendering private content; never skip server verification based on unverified cookie JSON payloads.

## Backend API, Storage & Exam Security

- **Auth & authorization by default:** Every protected endpoint must enforce server-side authentication, RBAC (`ADMIN`, `SUPERADMIN`, `QUESTION_MANAGER`, `STUDENT`), and object-level authorization (IDOR/BOLA prevention). Never rely on frontend checks.
- **Input & header hardening:** Enforce strict DTO validation/allowlisting, UUID pipe validation, body size limits, pagination bounds, global rate limiting, safe CORS, proxy trust, security headers (`Helmet` / CSP / `X-Frame-Options` / `Referrer-Policy` / `no-store` on private responses), and redacted error responses without stack traces.
- **Question bank & storage:** Validate uploaded files by size, MIME type, and actual file signature (magic bytes); neutralize formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`) in all `.xlsx` and `.csv` exports; enforce SSRF protections on remote image fetches; store confidential question/exam media in private storage with authorized access.
- **Exam & student integrity:** Enforce eligibility, unpublished-test restrictions, server-authoritative timers, idempotent concurrent submissions, immutable exam snapshots, and no pre-publication answer exposure.

## Secrets, Observability & Dependency Hygiene

- **Secrets & environment:** Keep server-only secrets server-only, validate required env vars at startup, fail closed on environment isolation, and report any exposed secrets using redacted identifiers only.
- **Logging & audit:** Include request correlation IDs, structured auth/admin audit logs, and health/readiness checks while strictly redacting passwords, tokens, OTPs, `Authorization` headers, and raw cookies.
- **Supply chain:** Maintain lockfile consistency, avoid unsafe `spawn(..., { shell: true })` with argument arrays (`DEP0190`), and do not run `npm audit fix --force` or unapproved major upgrades.

## OWASP ASVS Level 2 & Regression Verification

- Verify security controls against **OWASP ASVS Level 2** and applicable **OWASP Top 10 / API Security Top 10** requirements in the isolated test environment only.
- Use TDD for confirmed defects and maintain automated Playwright/unit/integration regression tests for browser storage, cookie `HttpOnly`/`Secure`/`SameSite` attributes, session lifecycle, cross-account RBAC/IDOR, and curriculum persistence.
- Run database/browser mutation suites with `workers: 1`, deterministic manifest-tracked fixtures, and verified cleanup.
