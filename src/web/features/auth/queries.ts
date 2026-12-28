import { lockout, normalizeUsername } from "@kui/core/people";
import { cookies } from "next/headers";
import type { Route } from "next";
import type { User } from "@kui/core/people";
import type { Instant } from "@kui/core/shared";
import { backend } from "../../server/data/select";
import { currentViewer } from "../../server/auth/viewer";

export const loadSignInPage = async (
  reason: string | undefined,
): Promise<{
  readonly savedUsername: string;
  readonly expired: boolean;
  readonly lockoutUntil: Instant | null;
}> => {
  const store = await cookies();
  const savedUsername = store.get("kui_last_username")?.value ?? "";
  const data = await backend().catch(() => null);
  if (data === null || savedUsername === "") {
    return { savedUsername, expired: reason === "expired", lockoutUntil: null };
  }
  const failures = await data.signInFailures.byUsername(normalizeUsername(savedUsername));
  const state = lockout(failures, data.clock.now());
  return {
    savedUsername,
    expired: reason === "expired",
    lockoutUntil: state.locked ? state.until : null,
  };
};

export const requireViewer = async (): Promise<
  { readonly ok: true; readonly user: User } | { readonly ok: false }
> => {
  const data = await backend().catch(() => null);
  if (data === null) return { ok: false };
  const user = await currentViewer(data).catch(() => null);
  if (user === null) return { ok: false };
  return { ok: true, user };
};

export const requireAdmin = async (): Promise<
  { readonly ok: true; readonly user: User } | { readonly ok: false; readonly redirect: Route }
> => {
  const gate = await requireViewer();
  if (!gate.ok) return { ok: false, redirect: "/sign-in" };
  if (gate.user.role !== "admin") return { ok: false, redirect: "/volunteer" as Route };
  return gate;
};

export const requireVolunteer = async (): Promise<
  { readonly ok: true; readonly user: User } | { readonly ok: false; readonly redirect: Route }
> => {
  const gate = await requireViewer();
  if (!gate.ok) return { ok: false, redirect: "/sign-in" };
  if (gate.user.role !== "volunteer") return { ok: false, redirect: "/" };
  return gate;
};
