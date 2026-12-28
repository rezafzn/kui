import type { Role } from "@kui/core/people";
import type { Route } from "next";

export const adminHomePath = "/";
export const volunteerHomePath = "/";

export const homePathFor = (role: Role): Route => (role === "admin" ? adminHomePath : volunteerHomePath);

const isSafeNext = (next: string): boolean =>
  next.startsWith("/") && !next.startsWith("//") && next !== "/sign-in" && !next.startsWith("/sign-in/");

const adminOnly = (path: string): boolean =>
  path === "/volunteers" ||
  path.startsWith("/volunteers/") ||
  path === "/analytics" ||
  path.startsWith("/analytics/");

const volunteerOnly = (path: string): boolean => path === "/my-progress" || path.startsWith("/my-progress/");

export const destinationAfterSignIn = (role: Role, next: string): Route => {
  const home = homePathFor(role);
  if (!isSafeNext(next) || next === "/") return home;
  if (role === "volunteer" && adminOnly(next)) return home;
  if (role === "admin" && volunteerOnly(next)) return home;
  return next as Route;
};
