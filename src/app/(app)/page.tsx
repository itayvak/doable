import { TaskList } from "@/components/task-list";
import { requireUser } from "@/lib/auth";
import { listProperties } from "@/lib/properties";
import { listTasks } from "@/lib/tasks";

export default async function HomePage() {
  const user = await requireUser();
  const [tasks, properties] = await Promise.all([listTasks(user.id), listProperties(user.id)]);
  return <TaskList tasks={tasks} properties={properties} />;
}
