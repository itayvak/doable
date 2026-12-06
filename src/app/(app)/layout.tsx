import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/auth";
import { listProperties } from "@/lib/properties";

/** Every page in (app) is for logged-in users, inside the sidebar / bottom bar. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: React.ReactNode }) {
  // Not a security boundary: anything that reads or changes data must check
  // the user itself (see requireUser / getAdmin in lib/auth.ts).
  const user = await requireUser();
  // For the new-task sheet, which is on every page.
  const properties = await listProperties(user.id);
  return (
    <AppShell user={user} properties={properties}>
      {children}
    </AppShell>
  );
}
