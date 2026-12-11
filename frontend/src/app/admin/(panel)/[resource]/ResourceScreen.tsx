"use client";

import { ResourcePage } from "@/components/admin/ResourcePage";
import { resources } from "@/components/admin/resources";

export function ResourceScreen({ resource }: { resource: string }) {
  return <ResourcePage def={resources[resource]} />;
}
