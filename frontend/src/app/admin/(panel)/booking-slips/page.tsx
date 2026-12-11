"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  btn,
  Empty,
  ErrorState,
  PageHeader,
  Pagination,
  SearchInput,
  Table,
  TableSkeleton,
  td,
  th,
  tr,
} from "@/components/admin/ui";
import { api, qs } from "@/lib/admin/client";
import { fmtDate, rupees } from "@/lib/admin/format";
import { useUrlFilters } from "@/lib/admin/hooks";
import type { BookingSlipRow, Page } from "@/lib/admin/types";
import { cn } from "@/lib/utils";

const KEYS = ["q"] as const;

function NewBooking() {
  return (
    <Link href="/admin/booking-slips/new" className={btn("primary")}>
      <Plus className="size-4" /> New booking
    </Link>
  );
}

export default function BookingSlipsPage() {
  const router = useRouter();
  const { values: f, page, set } = useUrlFilters(KEYS);
  const list = useQuery({
    queryKey: ["booking-slips", f.q, page],
    queryFn: () =>
      api<Page<BookingSlipRow>>(
        `booking-slips${qs({ q: f.q, page, page_size: 25 })}`,
      ),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader
        title="Booking slips"
        description="Bookings taken at the office or on the phone, with a bill to print, download or send on WhatsApp."
        actions={<NewBooking />}
      />

      <div className="mb-4 max-w-md">
        <SearchInput
          value={f.q}
          onChange={(q) => set({ q })}
          placeholder="Slip no., name, mobile or destination"
        />
      </div>

      {list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data ? (
        <TableSkeleton />
      ) : list.data.items.length === 0 ? (
        <Empty
          title={f.q ? "No slips match" : "No booking slips yet"}
          action={!f.q && <NewBooking />}
        >
          {f.q
            ? "Try a slip number, the customer's name or mobile."
            : "Add a booking to create its slip and bill. Slip numbers start at 800."}
        </Empty>
      ) : (
        <>
          <Table className={cn(list.isPlaceholderData && "opacity-60")}>
            <thead>
              <tr>
                <th className={th}>Slip no.</th>
                <th className={th}>Customer</th>
                <th className={th}>Destination</th>
                <th className={cn(th, "text-right")}>Total</th>
                <th className={cn(th, "text-right")}>Received</th>
                <th className={cn(th, "text-right")}>Balance</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((s) => (
                <tr
                  key={s.id}
                  className={cn(tr, "cursor-pointer")}
                  onClick={() => router.push(`/admin/booking-slips/${s.id}`)}
                >
                  <td className={td}>
                    <Link
                      href={`/admin/booking-slips/${s.id}`}
                      className="font-mono text-base font-bold text-saffron-600 hover:underline"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {s.slip_no}
                    </Link>
                    <p className="text-xs text-ink-500">
                      Booked {fmtDate(s.booking_date)}
                    </p>
                  </td>
                  <td className={td}>
                    <p className="font-semibold text-ink-900">
                      {s.customer_name}
                    </p>
                    <p className="text-xs text-ink-500">{s.mobile}</p>
                  </td>
                  <td className={cn(td, "max-w-[18rem]")}>
                    <p className="truncate">{s.tour_name}</p>
                    <p className="text-xs text-ink-500">
                      {s.tour_date ? fmtDate(s.tour_date) : "Departure not set"} ·{" "}
                      {s.adults + s.children} pax
                      {s.children
                        ? ` (${s.adults} + ${s.children} child${s.children > 1 ? "ren" : ""})`
                        : ""}
                    </p>
                  </td>
                  <td className={cn(td, "text-right tabular-nums")}>
                    {rupees(s.amount_total)}
                  </td>
                  <td
                    className={cn(
                      td,
                      "text-right tabular-nums text-emerald-700",
                    )}
                  >
                    {rupees(s.amount_paid)}
                  </td>
                  <td
                    className={cn(
                      td,
                      "text-right font-semibold tabular-nums",
                      s.amount_due > 0 ? "text-ink-900" : "text-emerald-700",
                    )}
                  >
                    {s.amount_due > 0 ? rupees(s.amount_due) : "Paid"}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination
            page={page}
            pages={list.data.pages}
            total={list.data.total}
            onPage={(p) => set({ page: p })}
          />
        </>
      )}
    </>
  );
}
