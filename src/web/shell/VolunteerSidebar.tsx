import type { ReactNode } from "react";
import type { NavEntry } from "./NavItem";
import { Sidebar } from "./Sidebar";
import { volunteerNav } from "./volunteerNav";

interface VolunteerSidebarProps {
  readonly entries?: readonly NavEntry[];
  readonly search?: ReactNode;
  readonly user: { readonly name: string; readonly role: string };
  readonly userAction?: ReactNode;
}

export function VolunteerSidebar({
  entries = volunteerNav,
  search,
  user,
  userAction,
}: VolunteerSidebarProps) {
  return <Sidebar entries={entries} search={search} user={user} userAction={userAction} />;
}
