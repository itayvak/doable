"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Button, Card, CardContent, Typography } from "anvilui";
import type { Task, TaskProperty } from "@/lib/types";
import { PageSkeleton } from "./page-skeleton";
import { TaskList } from "./task-list";
import { useViews } from "./views";

/** The view in the URL. The views come from the layout, which the sidebar shows too. */
function useCurrentView() {
  const { id } = useParams<{ id: string }>();
  return useViews().views.find((view) => view.id === id);
}

/** A view's page: the task list with the view's filters and sort, which it saves as they change. */
export function ViewPage({ tasks, properties }: { tasks: Task[]; properties: TaskProperty[] }) {
  const view = useCurrentView();
  if (!view) {
    return (
      <div className="page">
        <Typography type="h4" as="h1" className="page-title">
          View not found
        </Typography>
        <Card>
          <CardContent className="empty-filtered">
            This view doesn&apos;t exist anymore.
            <Button fillType="text" nativeButton={false} render={<Link href="/" />}>
              Go to all tasks
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }
  // Keyed, so going from one view to another starts from that view's settings.
  return <TaskList key={view.id} tasks={tasks} properties={properties} view={view} />;
}

/** While a view's tasks load: its name over pulsing rows. */
export function ViewSkeleton() {
  return <PageSkeleton title={useCurrentView()?.name ?? "View"} />;
}
