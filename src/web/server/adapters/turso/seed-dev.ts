import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "node:process";
import { migrate } from "drizzle-orm/libsql/migrator";
import { fixedClock } from "@kui/core/shared";
import { fixtureNow, fixtureSeed } from "../mock/fixtures";
import { devSeedPassword } from "../../auth/dev-credentials";
import { resetAuthState, ensureAuthSeeded } from "../../auth/instance";
import { connect, databaseBackend, tursoClient } from "./backend";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../../../../..");

const assertDevTarget = (url: string): void => {
  if (url.toLowerCase().includes("kui-prod")) {
    throw new Error("refusing to seed the kui-prod Turso database");
  }
  if (env["KUI_ALLOW_TURSO_SEED"] !== "1") {
    throw new Error("set KUI_ALLOW_TURSO_SEED=1 to run the dev seed script");
  }
};

const seedDomain = async (data: ReturnType<typeof databaseBackend>) => {
  for (const user of fixtureSeed.users) await data.users.save(user);
  for (const project of fixtureSeed.projects) await data.projects.save(project);
  for (const task of fixtureSeed.tasks) await data.tasks.save(task);
  for (const enrollment of fixtureSeed.enrollments) await data.enrollments.save(enrollment);
  for (const view of fixtureSeed.recentViews) await data.recentViews.save(view);
};

const seedAuth = async () => {
  const password = devSeedPassword();
  if (password === "") throw new Error("KUI_DEV_SEED_PASSWORD is required for Turso dev seed");
  resetAuthState();
  const auth = await ensureAuthSeeded();
  const api = auth.api as unknown as {
    signUpEmail: (input: {
      body: { email: string; name: string; password: string; username: string };
    }) => Promise<unknown>;
  };
  for (const user of fixtureSeed.users) {
    await api.signUpEmail({
      body: { email: user.email, name: user.name, password, username: user.username },
    });
  }
};

const main = async () => {
  const url = env["TURSO_DATABASE_URL"];
  if (url === undefined || url === "") throw new Error("TURSO_DATABASE_URL is not set");
  assertDevTarget(url);
  env["KUI_DATA"] = "turso";
  const db = connect(tursoClient());
  await migrate(db, { migrationsFolder: join(root, "drizzle") });
  const data = databaseBackend(db, fixedClock(fixtureNow));
  await seedDomain(data);
  await seedAuth();
};

await main();
