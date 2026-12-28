import {
  canSignIn,
  lockout,
  normalizeUsername,
  signInGenericError,
  signInLockoutBody,
  signInRateLimitTitle,
  type Role,
  type User,
} from "@kui/core/people";
import type { Instant } from "@kui/core/shared";
import { cookies, headers } from "next/headers";

const requestHeaders = async (): Promise<Headers> => {
  try {
    return await headers();
  } catch {
    return new Headers();
  }
};
import { ensureAuthSeeded } from "../../server/auth/instance";
import type { Backend } from "../../server/data/backend";

export type SignInResult =
  | { readonly ok: true; readonly role: Role }
  | {
      readonly ok: false;
      readonly kind: "invalid_input" | "locked" | "credentials" | "unavailable";
      readonly title?: string;
      readonly body?: string;
    };

const findUser = async (data: Backend, rawUsername: string): Promise<User | null> => {
  const username = normalizeUsername(rawUsername);
  const users = await data.users.all();
  return users.find((user) => user.username === username) ?? null;
};

const recordFailure = async (data: Backend, username: string, at: Instant): Promise<void> => {
  await data.signInFailures.add({ username, at });
};

export const attemptSignIn = async (
  data: Backend,
  raw: { readonly username: string; readonly password: string; readonly rememberMe: boolean },
): Promise<SignInResult> => {
  const username = normalizeUsername(raw.username);
  if (username === "" || raw.password === "") return { ok: false, kind: "invalid_input" };
  const store = await cookies();
  store.set("kui_last_username", username, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  const failures = await data.signInFailures.byUsername(username);
  const state = lockout(failures, data.clock.now());
  if (state.locked) {
    return {
      ok: false,
      kind: "locked",
      title: signInRateLimitTitle,
      body: signInLockoutBody(state.until),
    };
  }
  const user = await findUser(data, raw.username);
  if (user === null || !canSignIn(user)) {
    await recordFailure(data, username, data.clock.now());
    return { ok: false, kind: "credentials", title: signInGenericError };
  }
  const auth = await ensureAuthSeeded();
  const usernameApi = auth.api as typeof auth.api & {
    signInUsername: (input: {
      body: { username: string; password: string; rememberMe: boolean };
      headers: Headers;
    }) => Promise<unknown>;
  };
  const signedIn = await usernameApi
    .signInUsername({
      body: { username: user.username, password: raw.password, rememberMe: raw.rememberMe },
      headers: await requestHeaders(),
    })
    .catch(() => null);
  if (signedIn === null) {
    await recordFailure(data, username, data.clock.now());
    return { ok: false, kind: "credentials", title: signInGenericError };
  }
  await data.signInFailures.clear(username);
  return { ok: true, role: user.role };
};
