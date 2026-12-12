"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { Fragment, useState } from "react";
import { useTeam } from "@/components/admin/queries";
import { useUser } from "@/components/admin/session";
import { Badge, Empty, ErrorState, PageHeader, Pagination, Select, Table, TableSkeleton, td, th, tr } from "@/components/admin/ui";
import { api, qs } from "@/lib/admin/client";
import { fmtStamp, label, timeAgo } from "@/lib/admin/format";
import { useUrlFilters } from "@/lib/admin/hooks";
import type { AuditLog, Page } from "@/lib/admin/types";
import { cn } from "@/lib/utils";

const ENTITIES = ["package", "departure", "enquiry", "booking", "destination", "theme", "testimonial", "faq", "blog_post", "banner", "coupon", "cancellation_policy", "settings", "user"];
const ACTION_TONES: Record<string, "green" | "blue" | "red" | "amber" | "violet" | "gray"> = {
  create: "green",
  update: "blue",
  delete: "red",
  publish: "violet",
  refund: "amber",
  login: "gray",
};

function Diff({ diff }: { diff: Record<string, unknown> }) {
  const entries = Object.entries(diff);
  if (!entries.length) return <p className="text-xs text-ink-500">No field changes recorded.</p>;
  return (
    <dl className="grid gap-1.5 text-xs">
      {entries.map(([k, v]) => {
        const change = v as { old?: unknown; new?: unknown } | unknown;
        const isPair = change !== null && typeof change === "object" && ("old" in (change as object) || "new" in (change as object));
        const show = (x: unknown) => (typeof x === "string" ? x : JSON.stringify(x));
        return (
          <div key={k} className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-3 break-words">
            <dt className="font-semibold text-ink-700">{label(k)}</dt>
            <dd className="min-w-0 break-words font-mono text-[0.7rem]">
              {isPair ? (
                <>
                  <span className="bg-red-50 text-red-700 line-through decoration-red-300">{show((change as { old?: unknown }).old) ?? "–"}</span>
                  {" → "}
                  <span className="bg-emerald-50 text-emerald-800">{show((change as { new?: unknown }).new) ?? "–"}</span>
                </>
              ) : (
                show(change)
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export default function ActivityPage() {
  const me = useUser();
  const team = useTeam();
  const { values: f, page, set } = useUrlFilters(["entity", "user_id"] as const);
  const [openId, setOpenId] = useState<string | null>(null);
  const list = useQuery({
    queryKey: ["audit", f.entity, f.user_id, page],
    queryFn: () => api<Page<AuditLog>>(`audit-logs${qs({ entity: f.entity, user_id: f.user_id, page, page_size: 50 })}`),
    placeholderData: keepPreviousData,
    enabled: me.isAdmin,
  });

  if (!me.isAdmin) return <Empty title="Only admins can see the activity log" />;

  return (
    <>
      <PageHeader title="Activity log" description="Every change made in the admin panel: who, what and when." />
      <div className="mb-4 flex flex-wrap gap-2">
        <Select value={f.entity} onChange={(e) => set({ entity: e.target.value })} options={ENTITIES} placeholder="Everything" className="w-52" />
        <Select value={f.user_id} onChange={(e) => set({ user_id: e.target.value })} options={(team.data ?? []).map((u) => ({ value: u.id, label: u.name }))} placeholder="Everyone" className="w-52" />
      </div>
      {list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data ? (
        <TableSkeleton />
      ) : list.data.items.length === 0 ? (
        <Empty title="No activity yet" />
      ) : (
        <>
          <Table className={cn(list.isPlaceholderData && "opacity-60")}>
            <thead>
              <tr>
                <th className={th}>When</th>
                <th className={th}>Who</th>
                <th className={th}>Action</th>
                <th className={th}>What</th>
                <th className={th}>
                  <span className="sr-only">Details</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((a) => (
                <Fragment key={a.id}>
                  <tr className={cn(tr, "cursor-pointer")} onClick={() => setOpenId(openId === a.id ? null : a.id)}>
                    <td className={cn(td, "whitespace-nowrap text-ink-700")} title={fmtStamp(a.created_at)}>
                      {timeAgo(a.created_at)}
                    </td>
                    <td className={cn(td, "whitespace-nowrap font-medium")}>{a.user_name ?? "System"}</td>
                    <td className={td}>
                      <Badge tone={ACTION_TONES[a.action] ?? "gray"}>{label(a.action)}</Badge>
                    </td>
                    <td className={td}>
                      <span className="text-ink-500">{label(a.entity)}</span> {a.summary && <span className="text-ink-900">· {a.summary}</span>}
                    </td>
                    <td className={cn(td, "w-10")}>
                      <ChevronDown className={cn("size-4 text-ink-500 transition-transform", openId === a.id && "rotate-180")} />
                    </td>
                  </tr>
                  {openId === a.id && (
                    <tr>
                      <td colSpan={5} className="border-b border-ink-900/6 bg-sand-50/60 px-4 py-3">
                        <Diff diff={a.diff} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </Table>
          <Pagination page={page} pages={list.data.pages} total={list.data.total} onPage={(p) => set({ page: p })} />
        </>
      )}
    </>
  );
}
