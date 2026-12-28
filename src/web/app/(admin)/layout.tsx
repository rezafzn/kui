import type { ReactNode } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { AdminFrame } from "../../features/admin-home";
import { AccountSignOut, requireAdmin, requireVolunteer } from "../../features/auth";
import { MockDevPanel, OpenTabsPanel } from "../../features/open-tabs";

export const dynamic = "force-dynamic";

const requestPath = (headerStore: Headers): string => headerStore.get("x-kui-pathname") ?? "/";

export default async function AdminLayout({ children }: { readonly children: ReactNode }) {
  const gate = await requireAdmin();
  if (!gate.ok) {
    const volunteer = await requireVolunteer();
    if (!volunteer.ok) redirect("/sign-in");
    if (requestPath(await headers()) !== "/") redirect("/");
    notFound();
  }
  return (
    <AdminFrame
      accountMenu={<AccountSignOut />}
      dock={
        <>
          <OpenTabsPanel />
          <MockDevPanel />
        </>
      }
    >
      {children}
    </AdminFrame>
  );
}
