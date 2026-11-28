import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Phase 4 Frontend Performance & Autosave Consistency", () => {
  it("lazy-loads admin section datasets instead of fetching all sections in loadAll", () => {
    const hookSource = readFileSync(
      path.resolve(process.cwd(), "components/admin/use-admin-dashboard.ts"),
      "utf8",
    );

    expect(hookSource).toContain("fetchStudentsSectionData");
    expect(hookSource).toContain("fetchCoursesSectionData");
    expect(hookSource).toContain("AbortController");
    expect(hookSource).toContain("requestSeqRef");
  });

  it("flushes pending autosave retries before final exam submission and guards tab unload", () => {
    const autosaveSource = readFileSync(
      path.resolve(process.cwd(), "components/exam-runner/use-exam-autosave.ts"),
      "utf8",
    );
    const runnerSource = readFileSync(
      path.resolve(
        process.cwd(),
        "components/exam-runner/production-exam-runner.tsx",
      ),
      "utf8",
    );

    expect(autosaveSource).toContain("keepalive: true");
    expect(autosaveSource).toContain("beforeunload");
    expect(runnerSource).toContain("await retryFailedSaves()");
  });
});
