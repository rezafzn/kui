import { env } from "node:process";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "turso",
  schema: ["../src/web/server/adapters/turso/schema.ts", "../src/web/server/adapters/turso/auth-schema.ts"],
  out: "../drizzle",
  dbCredentials: {
    url: env["TURSO_DATABASE_URL"] ?? "",
    authToken: env["TURSO_AUTH_TOKEN"] ?? "",
  },
});
