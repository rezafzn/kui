import { NextRequest } from "next/server";
import { describe, expect, test } from "vitest";
import { middleware } from "../../middleware";

const requestFor = (path: string, session?: string): NextRequest => {
  const request = new NextRequest(new URL(path, "http://localhost"));
  if (session !== undefined) request.cookies.set("better-auth.session_token", session);
  return request;
};

describe("session middleware", () => {
  test("an unauthenticated visit to /volunteer is sent to sign-in with next", () => {
    const response = middleware(requestFor("/volunteer"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/sign-in?next=%2Fvolunteer");
  });

  test("an unauthenticated visit to a nested volunteer path keeps next", () => {
    const response = middleware(requestFor("/volunteer/projects"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/sign-in?next=%2Fvolunteer%2Fprojects");
  });

  test("a session cookie lets /volunteer through", () => {
    const request = requestFor("/volunteer/tasks", "session");
    const response = middleware(request);
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });
});
