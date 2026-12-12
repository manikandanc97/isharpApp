import { describe, expect, it } from "vitest";
import { createExamAutosaveController } from "./use-exam-autosave";
import type { StudentAnswerState } from "./exam.types";

describe("createExamAutosaveController", () => {
  it("serializes rapid select -> clear -> select for the same question so final answer is never lost", async () => {
    const sentPayloads: Array<{ selectedOptionId: string | null }> = [];
    let activeRequests = 0;
    let maxConcurrent = 0;

    const mockFetch: typeof fetch = async (_url, init) => {
      activeRequests += 1;
      maxConcurrent = Math.max(maxConcurrent, activeRequests);
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        selectedOptionId: string | null;
      };
      // First request is intentionally slower than subsequent ones
      const delay = sentPayloads.length === 0 ? 40 : 5;
      await new Promise((r) => setTimeout(r, delay));
      sentPayloads.push(body);
      activeRequests -= 1;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const controller = createExamAutosaveController({
      attemptId: "attempt-1",
      fetchImpl: mockFetch,
      isOnline: () => true,
    });

    const base: StudentAnswerState = {
      questionId: "q-1",
      markedForReview: false,
      visited: true,
      timeSpentSeconds: 3,
    };

    const p1 = controller.saveAnswer({ ...base, selectedOptionId: "opt-A" });
    const p2 = controller.saveAnswer({ ...base, selectedOptionId: undefined });
    const p3 = controller.saveAnswer({ ...base, selectedOptionId: "opt-A" });

    await Promise.all([p1, p2, p3]);

    expect(maxConcurrent).toBe(1);
    expect(sentPayloads.map((p) => p.selectedOptionId)).toEqual([
      "opt-A",
      null,
      "opt-A",
    ]);
  });

  it("awaits in-flight autosave during expiry/submit flush before submitting", async () => {
    const events: string[] = [];
    let resolveInFlight!: () => void;

    const mockFetch: typeof fetch = async () => {
      events.push("answer-start");
      await new Promise<void>((resolve) => {
        resolveInFlight = resolve;
      });
      events.push("answer-end");
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const controller = createExamAutosaveController({
      attemptId: "attempt-2",
      fetchImpl: mockFetch,
      isOnline: () => true,
    });

    void controller.saveAnswer({
      questionId: "q-1",
      selectedOptionId: "opt-B",
      markedForReview: false,
      visited: true,
      timeSpentSeconds: 5,
    });

    // Wait a microtask so fetch starts
    await Promise.resolve();
    const flushPromise = controller.flushRetryQueue().then(() => {
      events.push("submit-ready");
    });

    expect(events).toEqual(["answer-start"]);
    resolveInFlight();
    await flushPromise;
    expect(events).toEqual(["answer-start", "answer-end", "submit-ready"]);
  });

  it("queues failed save and retries successfully on submission retry flush", async () => {
    let callCount = 0;
    const statuses: string[] = [];

    const mockFetch: typeof fetch = async () => {
      callCount += 1;
      if (callCount === 1) {
        return new Response(JSON.stringify({ message: "503" }), {
          status: 503,
        });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const controller = createExamAutosaveController({
      attemptId: "attempt-3",
      fetchImpl: mockFetch,
      isOnline: () => true,
      onStatusChange: (s) => statuses.push(s),
    });

    const okFirst = await controller.saveAnswer({
      questionId: "q-1",
      selectedOptionId: "opt-C",
      markedForReview: false,
      visited: true,
      timeSpentSeconds: 2,
    });

    expect(okFirst).toBe(false);
    expect(controller.getRetryQueueSize()).toBe(1);

    await controller.flushRetryQueue();

    expect(callCount).toBe(2);
    expect(controller.getRetryQueueSize()).toBe(0);
    expect(statuses[statuses.length - 1]).toBe("saved");
  });
});
