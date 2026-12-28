import { describe, expect, test } from "vitest";
import { destinationAfterSignIn, homePathFor } from "./routes";

describe("role home paths", () => {
  test("admin lands on / and volunteer lands on /volunteer", () => {
    expect(homePathFor("admin")).toBe("/");
    expect(homePathFor("volunteer")).toBe("/volunteer");
  });

  test("an empty or unsafe next lands on the role homepage", () => {
    expect(destinationAfterSignIn("admin", "")).toBe("/");
    expect(destinationAfterSignIn("volunteer", "")).toBe("/volunteer");
    expect(destinationAfterSignIn("admin", "/")).toBe("/");
    expect(destinationAfterSignIn("volunteer", "/")).toBe("/volunteer");
    expect(destinationAfterSignIn("volunteer", "https://evil.example")).toBe("/volunteer");
    expect(destinationAfterSignIn("admin", "//evil.example")).toBe("/");
    expect(destinationAfterSignIn("volunteer", "/sign-in")).toBe("/volunteer");
  });

  test("a safe next is kept when the role may open it", () => {
    expect(destinationAfterSignIn("admin", "/analytics")).toBe("/analytics");
    expect(destinationAfterSignIn("admin", "/projects")).toBe("/projects");
    expect(destinationAfterSignIn("volunteer", "/volunteer")).toBe("/volunteer");
    expect(destinationAfterSignIn("volunteer", "/volunteer/projects")).toBe("/volunteer/projects");
    expect(destinationAfterSignIn("volunteer", "/volunteer/tasks")).toBe("/volunteer/tasks");
    expect(destinationAfterSignIn("volunteer", "/volunteer/my-progress")).toBe("/volunteer/my-progress");
  });

  test("a next the role cannot open falls back to the homepage", () => {
    expect(destinationAfterSignIn("volunteer", "/analytics")).toBe("/volunteer");
    expect(destinationAfterSignIn("volunteer", "/volunteers")).toBe("/volunteer");
    expect(destinationAfterSignIn("volunteer", "/projects")).toBe("/volunteer");
    expect(destinationAfterSignIn("volunteer", "/tasks")).toBe("/volunteer");
    expect(destinationAfterSignIn("volunteer", "/my-progress")).toBe("/volunteer");
    expect(destinationAfterSignIn("admin", "/my-progress")).toBe("/");
    expect(destinationAfterSignIn("admin", "/volunteer")).toBe("/");
    expect(destinationAfterSignIn("admin", "/volunteer/projects")).toBe("/");
    expect(destinationAfterSignIn("admin", "/volunteer/my-progress")).toBe("/");
  });
});
