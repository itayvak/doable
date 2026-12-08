import { Suspense } from "react";
import { cookies } from "next/headers";
import { AppShell, SIDEBAR_COOKIE } from "@/components/app-shell";
import { RTL_TASKS_COOKIE } from "@/lib/rtl-tasks";
import { requireUser } from "@/lib/auth";
import { listProperties } from "@/lib/properties";
import { viewTaskCount } from "@/lib/grouping";
import { listTasks } from "@/lib/tasks";
import { listViews } from "@/lib/views";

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
  // Properties for the new-task sheet, which is on every page; views for the
  // sidebar, and for the view pages, which pick theirs from them.
  const [properties, views, cookieStore] = await Promise.all([
    listProperties(user.id),
    listViews(user.id),
    cookies(),
  ]);
  // How many tasks each view shows, for those whose count is in the sidebar.
  // Worked out here, so the tasks themselves aren't sent for it.
  const counted = views.filter((view) => view.showCount);
  const tasks = counted.length ? await listTasks(user.id) : [];
  const taskCounts = Object.fromEntries(
    counted.map((view) => [view.id, viewTaskCount(tasks, properties, view)]),
  );
  return (
    <AppShell
      user={user}
      properties={properties}
      views={views}
      taskCounts={taskCounts}
      sidebarCollapsed={cookieStore.get(SIDEBAR_COOKIE)?.value === "collapsed"}
      rtlTasks={cookieStore.get(RTL_TASKS_COOKIE)?.value === "on"}
    >
      {children}
    </AppShell>
  );
}
