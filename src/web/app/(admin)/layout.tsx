import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AdminFrame } from "../../features/admin-home";
import { AccountSignOut, requireAdmin } from "../../features/auth";
import { MockDevPanel, OpenTabsPanel } from "../../features/open-tabs";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { readonly children: ReactNode }) {
  const gate = await requireAdmin();
  if (!gate.ok) redirect(gate.redirect);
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
