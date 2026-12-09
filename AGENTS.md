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
