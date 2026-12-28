import type { ReactNode } from "react";
import { AppHeader, type Account } from "./AppHeader";
import { AppShell } from "./AppShell";
import { VolunteerSidebar } from "./VolunteerSidebar";

const defaultTitle = "International Office Volunteer Team KPI Dashboard";

interface VolunteerShellProps {
  readonly title?: string;
  readonly date: string;
  readonly user: Account;
  readonly accountMenu: ReactNode;
  readonly dock?: ReactNode;
  readonly padding?: "default" | "wide";
  readonly search?: ReactNode;
  readonly userAction?: ReactNode;
  readonly children: ReactNode;
}

export function VolunteerShell({
  title = defaultTitle,
  date,
  user,
  accountMenu,
  dock,
  padding = "default",
  search,
  userAction,
  children,
}: VolunteerShellProps) {
  return (
    <AppShell
      header={<AppHeader title={title} date={date} account={user} accountMenu={accountMenu} />}
      sidebar={
        <VolunteerSidebar
          user={{ name: user.name, role: user.role }}
          search={search}
          userAction={userAction}
        />
      }
      dock={dock}
      padding={padding}
    >
      {children}
    </AppShell>
  );
}
