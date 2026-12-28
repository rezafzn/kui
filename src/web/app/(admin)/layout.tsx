import type { ReactNode } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { AdminFrame } from "../../features/admin-home";
import { AccountSignOut, requireAdmin, requireVolunteer } from "../../features/auth";
import { MockDevPanel, OpenTabsPanel } from "../../features/open-tabs";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { readonly children: ReactNode }) {
  const gate = await requireAdmin();
  if (!gate.ok) {
    const volunteer = await requireVolunteer();
    if (!volunteer.ok) redirect("/sign-in");
    const pathname = (await headers()).get("x-kui-pathname") ?? "/";
    if (pathname !== "/") redirect("/");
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
