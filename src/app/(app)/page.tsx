import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { TaskList } from "@/components/task-list";
import { requireUser } from "@/lib/auth";
import { listProperties } from "@/lib/properties";
import { listTasks } from "@/lib/tasks";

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
  const user = await requireUser();
  const [tasks, properties] = await Promise.all([listTasks(user.id), listProperties(user.id)]);
  return <TaskList tasks={tasks} properties={properties} />;
}
