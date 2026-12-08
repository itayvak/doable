import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { TaskList } from "@/components/task-list";
import { listProperties } from "@/lib/properties";
import { listTasks } from "@/lib/tasks";
import { requireWorkspace } from "@/lib/workspaces";

// The data reads sit inside Suspense so navigating here from another page
// shows the skeleton at once instead of waiting on the database.
export default function HomePage() {
  return (
    <Suspense fallback={<PageSkeleton title="All Tasks" />}>
      <Tasks />
    </Suspense>
  );
}

async function Tasks() {
  const { workspace } = await requireWorkspace();
  const [tasks, properties] = await Promise.all([listTasks(workspace.id), listProperties(workspace.id)]);
  return <TaskList tasks={tasks} properties={properties} />;
}
