import type { Route } from "next";
import type { NavEntry } from "./NavItem";

export const volunteerNav: readonly NavEntry[] = [
  { label: "Homepage", href: "/", icon: "home" },
  { label: "Projects", href: "/projects", icon: "projects" },
  { label: "Task", href: "/tasks", icon: "task" },
  { label: "My Progress", href: "/my-progress" as Route, icon: "analytics" },
];
