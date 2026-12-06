import type { Metadata } from "next";
import { PropertiesPage as Properties } from "@/components/properties-page";
import { requireUser } from "@/lib/auth";
import { listProperties } from "@/lib/properties";

export const metadata: Metadata = {
  title: "Properties · Doable",
};

export default async function PropertiesPage() {
  const user = await requireUser();
  const properties = await listProperties(user.id);
  return <Properties properties={properties} />;
}
