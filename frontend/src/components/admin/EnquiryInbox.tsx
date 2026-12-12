"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlarmClock, Download, MessageCircle, Phone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTeam } from "@/components/admin/queries";
import { useUser } from "@/components/admin/session";
import { Btn, Empty, ErrorState, PageHeader, Pagination, SearchInput, Select, StatusBadge, Table, TableSkeleton, td, th, tr } from "@/components/admin/ui";
import { api, download, qs } from "@/lib/admin/client";
import { fmtDate, fmtStamp, label, showError, timeAgo } from "@/lib/admin/format";
import { useUrlFilters } from "@/lib/admin/hooks";
import type { EnquiryRow, Page } from "@/lib/admin/types";
import { cn } from "@/lib/utils";

const STATUSES = ["new", "contacted", "quoted", "won", "lost", "spam"] as const;
// Custom trips have their own page (/admin/custom-trips), so the main inbox leaves them out.
const TYPES = ["quick", "package", "contact", "group", "booking"] as const;
const KEYS = ["q", "status", "type", "assigned", "follow_up_due", "sort"] as const;

/** The enquiry inbox. `custom` shows only trip-planner requests, which have their own page in the sidebar. */
export function EnquiryInbox({ custom = false }: { custom?: boolean }) {
  const base = custom ? "/admin/custom-trips" : "/admin/enquiries";
  const me = useUser();
  const router = useRouter();
  const team = useTeam();
  const { values: f, page, set } = useUrlFilters(KEYS);
  const [exporting, setExporting] = useState(false);

  const filters = {
    q: f.q,
    status: f.status,
    type: custom ? "custom" : f.type,
    exclude_type: custom || f.type ? undefined : "custom",
    assigned_to: f.assigned && f.assigned !== "none" ? (f.assigned === "me" ? me.id : f.assigned) : undefined,
    unassigned: f.assigned === "none" || undefined,
    follow_up_due: f.follow_up_due === "true" || undefined,
    sort: f.sort || undefined,
  };
  const list = useQuery({
    queryKey: ["enquiries", filters, page],
    queryFn: () => api<Page<EnquiryRow>>(`enquiries${qs({ ...filters, page, page_size: 25 })}`),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });

  const assignOptions = [
    { value: "me", label: "Assigned to me" },
    { value: "none", label: "Unassigned" },
    ...(team.data ?? []).filter((u) => u.is_active && u.id !== me.id).map((u) => ({ value: u.id, label: u.name })),
  ];

  return (
    <>
      <PageHeader
        title={custom ? "Custom trips" : "Enquiries"}
        description={
          custom
            ? "Requests from the Customized Tour planner and the home page form. Design the trip, send a quote, and move it from New to Won."
            : "Every other form on the website lands here. Work them from New to Won."
        }
        actions={
          <Btn
            loading={exporting}
            onClick={async () => {
              setExporting(true);
              try {
                await download(`enquiries/export.csv${qs(filters)}`, custom ? "custom-trips.csv" : "enquiries.csv");
              } catch (err) {
                showError(err);
              } finally {
                setExporting(false);
              }
            }}
          >
            <Download className="size-4" /> Export CSV
          </Btn>
        }
      />

      <div className="relative mb-4 flex gap-1 overflow-x-auto border-b border-ink-900/10">
        {[{ value: "", label: "All" }, ...STATUSES.map((s) => ({ value: s, label: label(s) }))].map((s) => (
          <button
            key={s.value}
            type="button"
            onClick={() => set({ status: s.value })}
            className={cn(
              "-mb-px whitespace-nowrap border-b-2 px-3.5 py-2 text-sm font-semibold transition-colors",
              f.status === s.value ? "border-saffron-500 text-ink-900" : "border-transparent text-ink-500 hover:text-ink-900",
            )}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className={cn("mb-4 grid gap-2 sm:grid-cols-2", custom ? "lg:grid-cols-[1fr_auto_auto_auto]" : "lg:grid-cols-[1fr_auto_auto_auto_auto]")}>
        <SearchInput value={f.q} onChange={(q) => set({ q })} placeholder="Name, phone, email or reference" />
        {!custom && <Select value={f.type} onChange={(e) => set({ type: e.target.value })} options={TYPES} placeholder="All types" />}
        <Select value={f.assigned} onChange={(e) => set({ assigned: e.target.value })} options={assignOptions} placeholder="Anyone" />
        <Select
          value={f.sort}
          onChange={(e) => set({ sort: e.target.value })}
          options={[
            { value: "oldest", label: "Oldest first" },
            { value: "follow_up", label: "Follow-up date" },
          ]}
          placeholder="Newest first"
        />
        <button
          type="button"
          onClick={() => set({ follow_up_due: f.follow_up_due === "true" ? null : true })}
          className={cn(
            "inline-flex h-10 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-semibold transition",
            f.follow_up_due === "true" ? "border-amber-300 bg-amber-50 text-amber-800" : "border-ink-900/15 bg-white text-ink-700 hover:bg-sand-50",
          )}
        >
          <AlarmClock className="size-4" /> Follow-up due
        </button>
      </div>

      {list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data ? (
        <TableSkeleton />
      ) : list.data.items.length === 0 ? (
        <Empty title={custom ? "No custom trip requests" : "No enquiries match"}>
          {custom ? "Requests from the Customized Tour planner and the home page form show up here." : "Try clearing a filter or searching for something else."}
        </Empty>
      ) : (
        <>
          <Table className={cn(list.isPlaceholderData && "opacity-60")}>
            <thead>
              <tr>
                <th className={th}>Enquiry</th>
                <th className={th}>Customer</th>
                <th className={th}>{custom ? "Destinations" : "Interested in"}</th>
                <th className={th}>Travel</th>
                <th className={th}>Status</th>
                <th className={th}>Owner</th>
                <th className={th}>Follow-up</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((e) => {
                const overdue = e.follow_up_at && new Date(e.follow_up_at) < new Date() && !["won", "lost", "spam"].includes(e.status);
                return (
                  <tr key={e.id} className={cn(tr, "cursor-pointer")} onClick={() => router.push(`${base}/${e.id}`)}>
                    <td className={td}>
                      <p className="font-mono text-xs font-semibold text-ink-900">{e.reference_id}</p>
                      <p className="mt-0.5 text-xs text-ink-500" title={fmtStamp(e.created_at)}>
                        {timeAgo(e.created_at)}
                        {!custom && ` · ${label(e.type)}`}
                      </p>
                    </td>
                    <td className={td}>
                      <p className="font-semibold text-ink-900">{e.name}</p>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-ink-500">
                        <a href={`tel:${e.phone}`} onClick={(ev) => ev.stopPropagation()} className="inline-flex items-center gap-1 hover:text-ink-900">
                          <Phone className="size-3" /> {e.phone}
                        </a>
                        <a
                          href={`https://wa.me/${e.phone.replace(/\D/g, "")}`}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(ev) => ev.stopPropagation()}
                          className="text-[#1ebe5a] hover:text-[#128c42]"
                          aria-label={`WhatsApp ${e.name}`}
                        >
                          <MessageCircle className="size-3.5" />
                        </a>
                      </div>
                    </td>
                    <td className={cn(td, "max-w-[16rem]")}>
                      <p className="truncate">{e.package_title ?? e.destination ?? <span className="text-ink-500">{custom ? "Open to suggestions" : "General"}</span>}</p>
                      {e.utm_source && <p className="text-xs text-ink-500">via {e.utm_source}</p>}
                    </td>
                    <td className={cn(td, "whitespace-nowrap text-ink-700")}>
                      {e.travel_month ?? "–"}
                      <p className="text-xs text-ink-500">
                        {e.travellers} traveller{e.travellers === 1 ? "" : "s"}
                      </p>
                    </td>
                    <td className={td}>
                      <StatusBadge status={e.status} />
                    </td>
                    <td className={cn(td, "whitespace-nowrap text-ink-700")}>{e.assigned_to_name ?? <span className="text-ink-500">–</span>}</td>
                    <td className={cn(td, "whitespace-nowrap", overdue ? "font-semibold text-red-600" : "text-ink-700")}>
                      {e.follow_up_at ? fmtDate(e.follow_up_at, true) : "–"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          <Pagination page={page} pages={list.data.pages} total={list.data.total} onPage={(p) => set({ page: p })} />
        </>
      )}
    </>
  );
}
