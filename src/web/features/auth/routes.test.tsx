import { describe, expect, test } from "vitest";
import { destinationAfterSignIn, homePathFor } from "./routes";

describe("role home paths", () => {
  test("admin and volunteer homepages share the homepage route", () => {
    expect(homePathFor("admin")).toBe("/");
    expect(homePathFor("volunteer")).toBe("/");
  });

  test("an empty or unsafe next lands on the role homepage", () => {
    expect(destinationAfterSignIn("admin", "")).toBe("/");
    expect(destinationAfterSignIn("volunteer", "")).toBe("/");
    expect(destinationAfterSignIn("admin", "/")).toBe("/");
    expect(destinationAfterSignIn("volunteer", "https://evil.example")).toBe("/");
    expect(destinationAfterSignIn("admin", "//evil.example")).toBe("/");
    expect(destinationAfterSignIn("volunteer", "/sign-in")).toBe("/");
  });

  test("a safe next is kept when the role may open it", () => {
    expect(destinationAfterSignIn("admin", "/analytics")).toBe("/analytics");
    expect(destinationAfterSignIn("admin", "/projects")).toBe("/projects");
    expect(destinationAfterSignIn("volunteer", "/projects")).toBe("/projects");
    expect(destinationAfterSignIn("volunteer", "/my-progress")).toBe("/my-progress");
  });

  test("a next the role cannot open falls back to the homepage", () => {
    expect(destinationAfterSignIn("volunteer", "/analytics")).toBe("/");
    expect(destinationAfterSignIn("volunteer", "/volunteers")).toBe("/");
    expect(destinationAfterSignIn("admin", "/my-progress")).toBe("/");
  });
});
