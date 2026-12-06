import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { PropertiesPage as Properties } from "@/components/properties-page";
import { requireUser } from "@/lib/auth";
import { listProperties } from "@/lib/properties";

export const metadata: Metadata = {
  title: "Properties · Doable",
};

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
  const user = await requireUser();
  const properties = await listProperties(user.id);
  return <Properties properties={properties} />;
}
