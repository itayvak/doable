import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { PropertiesPage as Properties } from "@/components/properties-page";
import { listProperties } from "@/lib/properties";
import { requireWorkspace } from "@/lib/workspaces";

// The data reads sit inside Suspense so navigating here from another page
// shows the skeleton at once instead of waiting on the database.
export default function PropertiesPage() {
  return (
    <Suspense fallback={<PageSkeleton title="Properties" />}>
      <PropertiesData />
    </Suspense>
  );
}

async function PropertiesData() {
  const { workspace } = await requireWorkspace();
  const properties = await listProperties(workspace.id);
  return <Properties properties={properties} />;
}
