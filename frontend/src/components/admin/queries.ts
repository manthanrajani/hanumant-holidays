"use client";

import { useQuery } from "@tanstack/react-query";
import { api, fetchAll } from "@/lib/admin/client";
import type { CancellationPolicy, Option, PackageRow, User } from "@/lib/admin/types";

/** Shared lookups used by pickers across the panel. */
export function useTeam() {
  return useQuery({ queryKey: ["users"], queryFn: () => api<User[]>("users"), staleTime: 5 * 60_000 });
}

export function useDestinationOptions() {
  return useQuery({
    queryKey: ["options", "destinations"],
    queryFn: async () => (await fetchAll<{ id: string; name: string; region: string }>("destinations")).map((d) => ({ id: d.id, name: d.name, group: d.region })),
    staleTime: 5 * 60_000,
  });
}

export function useThemeOptions() {
  return useQuery({
    queryKey: ["options", "themes"],
    queryFn: async (): Promise<Option[]> => (await fetchAll<{ id: string; name: string }>("themes")).map((t) => ({ id: t.id, name: t.name })),
    staleTime: 5 * 60_000,
  });
}

export function usePolicyOptions() {
  return useQuery({
    queryKey: ["options", "cancellation-policies"],
    queryFn: () => fetchAll<CancellationPolicy>("cancellation-policies"),
    staleTime: 5 * 60_000,
  });
}

export function usePackageOptions() {
  return useQuery({
    queryKey: ["options", "packages"],
    queryFn: async () => (await fetchAll<PackageRow>("packages")).map((p) => ({ id: p.id, name: p.title, slug: p.slug, code: p.code, base_price: p.base_price })),
    staleTime: 60_000,
  });
}
