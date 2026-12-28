import type { Role } from "@kui/core/people";
import type { Route } from "next";

const adminHomePath = "/";
const volunteerHomePath = "/volunteer" as Route;

export const homePathFor = (role: Role): Route => (role === "admin" ? adminHomePath : volunteerHomePath);

const isSafeNext = (next: string): boolean =>
  next.startsWith("/") && !next.startsWith("//") && next !== "/sign-in" && !next.startsWith("/sign-in/");

const isVolunteerPath = (path: string): boolean =>
  path === volunteerHomePath || path.startsWith(`${volunteerHomePath}/`);

const volunteerOnly = (path: string): boolean =>
  isVolunteerPath(path) || path === "/my-progress" || path.startsWith("/my-progress/");

export const destinationAfterSignIn = (role: Role, next: string): Route => {
  const home = homePathFor(role);
  if (!isSafeNext(next) || next === "/") return home;
  if (role === "volunteer") return isVolunteerPath(next) ? (next as Route) : home;
  if (volunteerOnly(next)) return home;
  return next as Route;
};
