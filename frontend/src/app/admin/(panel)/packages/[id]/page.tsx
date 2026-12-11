"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { PackageEditor } from "@/components/admin/PackageEditor";
import { ErrorState, Skeleton } from "@/components/admin/ui";
import { api } from "@/lib/admin/client";
import type { PackageAdminOut } from "@/lib/admin/types";

export default function PackagePage() {
  const { id } = useParams<{ id: string }>();
  const isNew = id === "new";
  const q = useQuery({ queryKey: ["package", id], queryFn: () => api<PackageAdminOut>(`packages/${id}`), enabled: !isNew });

  if (isNew) return <PackageEditor pkg={null} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data)
    return (
      <div className="space-y-4">
        <Skeleton className="h-14 w-1/2" />
        <Skeleton className="h-96" />
      </div>
    );
  // Remount when switching packages so the form starts from the right values.
  return <PackageEditor key={q.data.id} pkg={q.data} />;
}
