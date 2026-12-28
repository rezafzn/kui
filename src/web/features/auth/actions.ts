"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { backend } from "../../server/data/select";
import { ensureAuthSeeded } from "../../server/auth/instance";
import { destinationAfterSignIn } from "./routes";
import { attemptSignIn, type SignInResult as SignInOutcome } from "./sign-in-flow";

export type SignInResult = SignInOutcome;

const formField = (formData: FormData, name: string): string => {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
};

const parseForm = (formData: FormData) => ({
  username: formField(formData, "username"),
  password: formField(formData, "password"),
  rememberMe: formData.get("rememberMe") === "true",
  next: formField(formData, "next"),
});

export const signIn = async (
  _prev: SignInResult | null,
  formData: FormData,
): Promise<SignInResult | null> => {
  const raw = parseForm(formData);
  const schema = z.object({
    username: z.string().min(1),
    password: z.string().min(1),
    rememberMe: z.boolean(),
    next: z.string(),
  });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { ok: false, kind: "invalid_input" };
  const data = await backend().catch(() => null);
  if (data === null) return { ok: false, kind: "unavailable" };
  const outcome = await attemptSignIn(data, parsed.data);
  if (!outcome.ok) return outcome;
  redirect(destinationAfterSignIn(outcome.role, parsed.data.next));
};

export const signOut = async () => {
  const auth = await ensureAuthSeeded();
  await auth.api.signOut({ headers: await headers() });
  redirect("/sign-in");
};
