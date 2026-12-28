import { env } from "node:process";
import { afterEach, describe, expect, test, vi } from "vitest";
import { volunteerAction } from "../../server/actions/guard";
import { volunteerRead } from "../../server/queries/read";
import { requireAdmin, requireVolunteer } from "./index";
import { requireViewer } from "./queries";

vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve({ get: () => undefined }),
  headers: () => Promise.resolve(new Headers()),
}));

afterEach(() => {
  delete env["KUI_MOCK_VIEWER"];
});

describe("auth guards", () => {
  test("requireVolunteer is exported for volunteer layouts", () => {
    expect(volunteerAction).toBeTypeOf("function");
    expect(volunteerRead).toBeTypeOf("function");
    expect(requireViewer).toBeTypeOf("function");
    expect(requireAdmin).toBeTypeOf("function");
    expect(requireVolunteer).toBeTypeOf("function");
  });

  test("an admin session passes requireAdmin and fails requireVolunteer", async () => {
    const admin = await requireAdmin();
    const volunteer = await requireVolunteer();
    expect(admin.ok).toBe(true);
    if (admin.ok) expect(admin.user.role).toBe("admin");
    expect(volunteer).toEqual({ ok: false, redirect: "/" });
  });

  test("a volunteer session passes requireVolunteer and fails requireAdmin", async () => {
    env["KUI_MOCK_VIEWER"] = "v1";
    const volunteer = await requireVolunteer();
    const admin = await requireAdmin();
    expect(volunteer.ok).toBe(true);
    if (volunteer.ok) {
      expect(volunteer.user.role).toBe("volunteer");
      expect(volunteer.user.username).toBe("ayu.lestari");
    }
    expect(admin).toEqual({ ok: false, redirect: "/volunteer" });
  });

  test("an unauthenticated viewer fails both role guards", async () => {
    env["KUI_MOCK_VIEWER"] = "missing-user";
    expect(await requireAdmin()).toEqual({ ok: false, redirect: "/sign-in" });
    expect(await requireVolunteer()).toEqual({ ok: false, redirect: "/sign-in" });
  });

  test("an archived volunteer fails both role guards", async () => {
    env["KUI_MOCK_VIEWER"] = "v10";
    expect(await requireAdmin()).toEqual({ ok: false, redirect: "/sign-in" });
    expect(await requireVolunteer()).toEqual({ ok: false, redirect: "/sign-in" });
  });
});
