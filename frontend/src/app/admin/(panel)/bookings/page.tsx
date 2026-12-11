"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { Empty, ErrorState, PageHeader, Pagination, SearchInput, Select, StatusBadge, Table, TableSkeleton, td, th, tr } from "@/components/admin/ui";
import { api, qs } from "@/lib/admin/client";
import { fmtDate, rupees, timeAgo } from "@/lib/admin/format";
import { useUrlFilters } from "@/lib/admin/hooks";
import type { BookingRow, Page } from "@/lib/admin/types";
import { cn } from "@/lib/utils";

const STATUSES = ["pending_payment", "partially_paid", "confirmed", "completed", "cancelled", "refunded"] as const;
const KEYS = ["q", "status", "needs_attention", "date_from", "date_to"] as const;

export default function BookingsPage() {
  const router = useRouter();
  const { values: f, page, set } = useUrlFilters(KEYS);
  const filters = {
    q: f.q,
    status: f.status,
    needs_attention: f.needs_attention === "true" || undefined,
    date_from: f.date_from,
    date_to: f.date_to,
  };
  const list = useQuery({
    queryKey: ["bookings", filters, page],
    queryFn: () => api<Page<BookingRow>>(`bookings${qs({ ...filters, page, page_size: 25 })}`),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });

  return (
    <>
      <PageHeader title="Bookings" description="Online bookings with seat holds and Razorpay payments." />

      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto_auto]">
        <SearchInput value={f.q} onChange={(q) => set({ q })} placeholder="Booking ref, name, phone or email" />
        <Select value={f.status} onChange={(e) => set({ status: e.target.value })} options={STATUSES} placeholder="All statuses" />
        <label className="flex items-center gap-2 text-sm text-ink-500">
          From
          <input type="date" value={f.date_from} onChange={(e) => set({ date_from: e.target.value })} className="h-10 rounded-lg border border-ink-900/15 bg-white px-2 text-sm text-ink-900" />
        </label>
        <label className="flex items-center gap-2 text-sm text-ink-500">
          to
          <input type="date" value={f.date_to} onChange={(e) => set({ date_to: e.target.value })} className="h-10 rounded-lg border border-ink-900/15 bg-white px-2 text-sm text-ink-900" />
        </label>
        <button
          type="button"
          onClick={() => set({ needs_attention: f.needs_attention === "true" ? null : true })}
          className={cn(
            "inline-flex h-10 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-semibold transition",
            f.needs_attention === "true" ? "border-red-300 bg-red-50 text-red-700" : "border-ink-900/15 bg-white text-ink-700 hover:bg-sand-50",
          )}
        >
          <TriangleAlert className="size-4" /> Needs attention
        </button>
      </div>

      {list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data ? (
        <TableSkeleton />
      ) : list.data.items.length === 0 ? (
        <Empty title="No bookings match">Bookings appear here as soon as a customer starts paying online.</Empty>
      ) : (
        <>
          <Table className={cn(list.isPlaceholderData && "opacity-60")}>
            <thead>
              <tr>
                <th className={th}>Booking</th>
                <th className={th}>Customer</th>
                <th className={th}>Tour</th>
                <th className={cn(th, "text-right")}>Total</th>
                <th className={cn(th, "text-right")}>Paid</th>
                <th className={cn(th, "text-right")}>Due</th>
                <th className={th}>Status</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((b) => (
                <tr key={b.id} className={cn(tr, "cursor-pointer")} onClick={() => router.push(`/admin/bookings/${b.id}`)}>
                  <td className={td}>
                    <p className="flex items-center gap-1.5 font-mono text-xs font-semibold text-ink-900">
                      {b.needs_attention && <TriangleAlert className="size-3.5 text-red-600" aria-label="Needs attention" />}
                      {b.booking_ref}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-500">{timeAgo(b.created_at)}</p>
                  </td>
                  <td className={td}>
                    <p className="font-semibold text-ink-900">{b.contact_name}</p>
                    <p className="text-xs text-ink-500">{b.contact_phone}</p>
                  </td>
                  <td className={cn(td, "max-w-[18rem]")}>
                    <p className="truncate">{b.package_title}</p>
                    <p className="text-xs text-ink-500">
                      {fmtDate(b.start_date)} · {b.travellers_count} pax
                    </p>
                  </td>
                  <td className={cn(td, "text-right tabular-nums")}>{rupees(b.amount_total)}</td>
                  <td className={cn(td, "text-right tabular-nums text-emerald-700")}>{rupees(b.amount_paid)}</td>
                  <td className={cn(td, "text-right font-semibold tabular-nums", b.amount_due > 0 ? "text-ink-900" : "text-ink-500")}>{rupees(b.amount_due)}</td>
                  <td className={td}>
                    <StatusBadge status={b.status} />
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
