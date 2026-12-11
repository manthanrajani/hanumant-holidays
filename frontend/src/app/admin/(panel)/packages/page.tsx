"use client";

/* eslint-disable @next/next/no-img-element -- small admin thumbnails */

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge, btn, Empty, ErrorState, IconBtn, PageHeader, Pagination, SearchInput, Select, Table, TableSkeleton, td, th, tr } from "@/components/admin/ui";
import { api, qs } from "@/lib/admin/client";
import { fmtDate, label, rupees, showError, timeAgo } from "@/lib/admin/format";
import { useUrlFilters } from "@/lib/admin/hooks";
import type { PackageAdminOut, PackageRow, Page } from "@/lib/admin/types";
import { cn } from "@/lib/utils";

const KEYS = ["q", "region", "published"] as const;

export default function PackagesPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { values: f, page, set } = useUrlFilters(KEYS);
  const filters = { q: f.q, region: f.region, published: f.published };
  const list = useQuery({
    queryKey: ["packages", filters, page],
    queryFn: () => api<Page<PackageRow>>(`packages${qs({ ...filters, page, page_size: 25 })}`),
    placeholderData: keepPreviousData,
  });

  const publish = useMutation({
    mutationFn: ({ id, is_published }: { id: string; is_published: boolean }) =>
      api<PackageAdminOut>(`packages/${id}/publish`, { method: "PATCH", json: { is_published } }),
    onSuccess: (pkg) => {
      qc.invalidateQueries({ queryKey: ["packages"] });
      qc.setQueryData(["package", pkg.id], pkg);
      toast.success(pkg.is_published ? `“${pkg.title}” is live` : `“${pkg.title}” hidden from the website`);
    },
    onError: (err) => showError(err),
  });
  const duplicate = useMutation({
    mutationFn: (id: string) => api<PackageAdminOut>(`packages/${id}/duplicate`, { method: "POST" }),
    onSuccess: (pkg) => {
      qc.invalidateQueries({ queryKey: ["packages"] });
      toast.success("Copy created as a draft");
      router.push(`/admin/packages/${pkg.id}`);
    },
    onError: (err) => showError(err),
  });

  return (
    <>
      <PageHeader
        title="Packages"
        description="Tours shown on the website, with their itineraries, prices and departure dates."
        actions={
          <Link href="/admin/packages/new" className={btn("primary")}>
            <Plus className="size-4" /> New package
          </Link>
        }
      />

      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <SearchInput value={f.q} onChange={(q) => set({ q })} placeholder="Search title or code" />
        <Select value={f.region} onChange={(e) => set({ region: e.target.value })} options={["india", "international"]} placeholder="All regions" />
        <Select
          value={f.published}
          onChange={(e) => set({ published: e.target.value })}
          options={[
            { value: "true", label: "Published" },
            { value: "false", label: "Drafts" },
          ]}
          placeholder="Published & drafts"
        />
      </div>

      {list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data ? (
        <TableSkeleton />
      ) : list.data.items.length === 0 ? (
        <Empty
          title="No packages found"
          action={
            <Link href="/admin/packages/new" className={btn("primary", "sm")}>
              <Plus className="size-4" /> New package
            </Link>
          }
        >
          {f.q || f.region || f.published ? "Try clearing the filters." : "Create your first tour package."}
        </Empty>
      ) : (
        <>
          <Table className={cn(list.isPlaceholderData && "opacity-60")}>
            <thead>
              <tr>
                <th className={th}>Package</th>
                <th className={th}>Type</th>
                <th className={cn(th, "text-right")}>From</th>
                <th className={th}>Departures</th>
                <th className={th}>Status</th>
                <th className={th}>Updated</th>
                <th className={th}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((p) => (
                <tr key={p.id} className={cn(tr, "cursor-pointer")} onClick={() => router.push(`/admin/packages/${p.id}`)}>
                  <td className={td}>
                    <div className="flex items-center gap-3">
                      <span className="size-12 shrink-0 overflow-hidden rounded-lg bg-sand-100">
                        {p.cover_image && <img src={p.cover_image} alt="" className="size-full object-cover" loading="lazy" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block max-w-[22rem] truncate font-semibold text-ink-900">{p.title}</span>
                        <span className="flex items-center gap-2 text-xs text-ink-500">
                          <span className="font-mono">{p.code}</span>
                          {p.is_bestseller && <Badge tone="amber">Bestseller</Badge>}
                        </span>
                      </span>
                    </div>
                  </td>
                  <td className={cn(td, "whitespace-nowrap text-ink-700")}>
                    {label(p.region)} · {label(p.tour_type)}
                    <p className="text-xs text-ink-500">{p.duration_days} days</p>
                  </td>
                  <td className={cn(td, "text-right font-semibold tabular-nums")}>{rupees(p.base_price)}</td>
                  <td className={cn(td, "whitespace-nowrap")}>
                    {p.upcoming_departures ? (
                      <>
                        <span className="font-medium">{p.upcoming_departures} upcoming</span>
                        <p className="text-xs text-ink-500">next {fmtDate(p.next_departure, true)}</p>
                      </>
                    ) : (
                      <span className="text-ink-500">None scheduled</span>
                    )}
                  </td>
                  <td className={td} onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      disabled={publish.isPending && publish.variables?.id === p.id}
                      onClick={() => publish.mutate({ id: p.id, is_published: !p.is_published })}
                      title={p.is_published ? "Click to hide from the website" : "Click to publish"}
                      className="disabled:opacity-50"
                    >
                      {p.is_published ? <Badge tone="green">● Live</Badge> : <Badge>Draft</Badge>}
                    </button>
                  </td>
                  <td className={cn(td, "whitespace-nowrap text-xs text-ink-500")}>{timeAgo(p.updated_at)}</td>
                  <td className={cn(td, "whitespace-nowrap text-right")} onClick={(e) => e.stopPropagation()}>
                    <IconBtn label="Duplicate" disabled={duplicate.isPending} onClick={() => duplicate.mutate(p.id)}>
                      <Copy className="size-4" />
                    </IconBtn>
                    {p.is_published && (
                      <a href={`/tours/${p.slug}`} target="_blank" rel="noreferrer" aria-label="View on website" title="View on website" className="inline-flex size-8 items-center justify-center rounded-lg text-ink-500 hover:bg-ink-900/5 hover:text-ink-900">
                        <ExternalLink className="size-4" />
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={page} pages={list.data.pages} total={list.data.total} onPage={(p) => set({ page: p })} />
        </>
      )}
    </>
  );
}
