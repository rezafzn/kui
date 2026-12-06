import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { memoryAdapter } from "better-auth/adapters/memory";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins";
import { env } from "node:process";
import * as authSchema from "../adapters/turso/auth-schema";
import { tursoDatabase } from "../adapters/turso/backend";
import { fixtureSeed } from "../adapters/mock/fixtures";
import { devSeedPassword } from "./dev-credentials";
import { authMemoryDb } from "./memory-store";

const secret = (): string => {
  const value = env["BETTER_AUTH_SECRET"];
  if (value !== undefined && value !== "") return value;
  if (env.NODE_ENV === "production") return "kui-e2e-placeholder-secret-32chars";
  return "kui-local-dev-only-secret-32chars!!";
};

const baseURL = (): string => env["BETTER_AUTH_URL"] ?? "http://127.0.0.1:3000";

const dataSource = (): "mock" | "turso" => (env["KUI_DATA"] === "turso" ? "turso" : "mock");

let seeded = false;

export const resetAuthState = (): void => {
  seeded = false;
  current = undefined;
};

interface UsernameSignUp {
  readonly email: string;
  readonly name: string;
  readonly password: string;
  readonly username: string;
  readonly rememberMe?: boolean;
}

interface UsernameSignIn {
  readonly body: { readonly username: string; readonly password: string; readonly rememberMe?: boolean };
  readonly headers: Headers;
}

type AuthApi = KuiAuth["api"] & {
  readonly signUpEmail: (input: { readonly body: UsernameSignUp }) => Promise<unknown>;
  readonly signInUsername: (input: UsernameSignIn) => Promise<unknown>;
};

const api = (auth: KuiAuth): AuthApi => auth.api as AuthApi;

const seedAccounts = async (auth: KuiAuth): Promise<void> => {
  if (seeded || dataSource() !== "mock") return;
  const password = devSeedPassword();
  if (password === "") return;
  const memory = authMemoryDb();
  const existing = memory["user"] ?? [];
  if (existing.length > 0) {
    seeded = true;
    return;
  }
  for (const user of fixtureSeed.users) {
    await api(auth).signUpEmail({
      body: { email: user.email, name: user.name, password, username: user.username },
    });
  }
  seeded = true;
};

type KuiAuth = ReturnType<typeof betterAuth>;

let current: KuiAuth | undefined;

const authOptions = () => ({
  secret: secret(),
  baseURL: baseURL(),
  basePath: "/api/auth",
  emailAndPassword: { enabled: true },
  session: {
    expiresIn: 60 * 60 * 24,
    updateAge: 60 * 60 * 12,
    cookieCache: {
      enabled: true,
      maxAge: 60 * 60 * 24,
    },
  },
  plugins: [username(), nextCookies()],
  user: {
    additionalFields: {
      role: { type: "string" as const, required: false },
    },
  },
});

const createAuth = (): KuiAuth => {
  const shared = authOptions();
  if (dataSource() === "turso") {
    return betterAuth({
      ...shared,
      database: drizzleAdapter(tursoDatabase(), { provider: "sqlite", schema: authSchema }),
    }) as unknown as KuiAuth;
  }
  return betterAuth({
    ...shared,
    database: memoryAdapter(authMemoryDb()),
  }) as unknown as KuiAuth;
};

const getAuth = (): KuiAuth => {
  current ??= createAuth();
  return current;
};

export const ensureAuthSeeded = async () => {
  const auth = getAuth();
  await seedAccounts(auth);
  return auth;
};
