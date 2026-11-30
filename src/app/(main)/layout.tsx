import { AppShell } from "@/components/shell";
import type { Role } from "@/lib/constants";
import { requireUser } from "@/server/guard";
import { isShadowMode } from "@/server/settings";

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const shadow = await isShadowMode();
  return (
    <AppShell user={{ name: user.name, role: user.role as Role }} shadow={shadow}>
      {children}
    </AppShell>
  );
}
