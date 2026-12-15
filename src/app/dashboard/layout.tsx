export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";
import { getCurrentUser, getSession } from "@/lib/auth";
import { WorkspaceRecovery } from "./workspace-recovery";
import { DashboardShell } from "@/components/ui";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) {
    if (!(await getSession())) redirect("/login");
    // A signed session alone cannot authorise access to any workspace.
    return <WorkspaceRecovery />;
  }
  if (user.role !== "ADMIN" && user.business && !user.business.onboardingComplete) {
    redirect("/onboarding");
  }

  return (
    <DashboardShell
      user={{
        name: user.name,
        email: user.email,
        role: user.role,
        businessName: user.business?.businessName,
      }}
    >
      {children}
    </DashboardShell>
  );
}
