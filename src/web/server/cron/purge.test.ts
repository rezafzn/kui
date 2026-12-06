import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { memoryBackend } from "../adapters/mock/memory";
import { fixtureNow, fixtureSeed } from "../adapters/mock/fixtures";
import { fixedClock } from "@kui/core/shared";
import { runPurgeCron } from "./purge";

vi.mock("../data/select", () => ({
  backend: vi.fn(),
}));

const backend = vi.mocked((await import("../data/select")).backend);

beforeEach(() => {
  process.env["CRON_SECRET"] = "cron-test-secret";
  backend.mockResolvedValue(memoryBackend(fixtureSeed, fixedClock(fixtureNow)));
});

afterEach(() => {
  delete process.env["CRON_SECRET"];
  vi.clearAllMocks();
});

describe("purge cron", () => {
  test("rejects requests without the cron secret", async () => {
    const response = await runPurgeCron(null);
    expect(response.status).toBe(401);
  });

  test("runs purgeCancelled when authorized", async () => {
    const response = await runPurgeCron("Bearer cron-test-secret");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(backend).toHaveBeenCalled();
  });
});
