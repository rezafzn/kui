import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient, type Client } from "@libsql/client";
import { migrate } from "drizzle-orm/libsql/migrator";
import {
  analyticsKpis,
  analyticsPeriod,
  projectStats,
  taskBoard,
  topPerformers,
  volunteerTable,
  withoutPurgeable,
} from "@kui/core/admin";
import { fixedClock } from "@kui/core/shared";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { fixtureNow, fixtureSeed } from "../mock/fixtures";
import { memoryBackend } from "../mock/memory";
import { connect, databaseBackend } from "./backend";

const directory = mkdtempSync(join(tmpdir(), "kui-parity-"));
let client: Client;

beforeAll(async () => {
  client = createClient({ url: `file:${join(directory, "parity.db")}` });
  await migrate(connect(client), { migrationsFolder: join(import.meta.dirname, "../../../../../drizzle") });
});

afterAll(() => {
  client.close();
  rmSync(directory, { recursive: true, force: true });
});

const loadFixture = async (data: ReturnType<typeof databaseBackend>) => {
  for (const user of fixtureSeed.users) await data.users.save(user);
  for (const project of fixtureSeed.projects) await data.projects.save(project);
  for (const task of fixtureSeed.tasks) await data.tasks.save(task);
  for (const enrollment of fixtureSeed.enrollments) await data.enrollments.save(enrollment);
};

describe("mock and turso parity", () => {
  test("critical admin outputs match after the same fixture seed", async () => {
    const clock = fixedClock(fixtureNow);
    const today = clock.today();
    const mock = memoryBackend(fixtureSeed, clock);
    const turso = databaseBackend(connect(client), clock);
    await loadFixture(turso);
    const mockSnap = withoutPurgeable(await mock.snapshot.load(), today);
    const tursoSnap = withoutPurgeable(await turso.snapshot.load(), today);
    const period = analyticsPeriod("4w", today);
    const filter = { query: "", division: "all" as const, positions: [] as const };
    expect(projectStats(mockSnap)).toEqual(projectStats(tursoSnap));
    expect(topPerformers(mockSnap, today)).toEqual(topPerformers(tursoSnap, today));
    expect(taskBoard(mockSnap, today)).toEqual(taskBoard(tursoSnap, today));
    expect(analyticsKpis(mockSnap, period)).toEqual(analyticsKpis(tursoSnap, period));
    expect(volunteerTable(mockSnap, filter, today, clock.now())).toEqual(
      volunteerTable(tursoSnap, filter, today, clock.now()),
    );
  }, 30_000);
});
