import { Suspense } from "react";
import { ViewPage, ViewSkeleton } from "@/components/view-page";
import { requireUser } from "@/lib/auth";
import { listProperties } from "@/lib/properties";
import { listTasks } from "@/lib/tasks";

// The view itself (name, filters, sort) comes from the layout, which loads
// every view for the sidebar; the page picks it by the id in the URL.
// The data reads sit inside Suspense so navigating here from another page
// shows the skeleton at once instead of waiting on the database.
export default function ViewRoute() {
  return (
    <Suspense fallback={<ViewSkeleton />}>
      <ViewTasks />
    </Suspense>
  );
}

async function ViewTasks() {
  const user = await requireUser();
  const [tasks, properties] = await Promise.all([listTasks(user.id), listProperties(user.id)]);
  return <ViewPage tasks={tasks} properties={properties} />;
}
