"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { BookingSlipForm } from "@/components/admin/BookingSlipForm";
import { ErrorState, PageHeader, Skeleton } from "@/components/admin/ui";
import { api } from "@/lib/admin/client";
import type { BookingSlip } from "@/lib/admin/types";

export default function BookingSlipPage() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery({
    queryKey: ["booking-slip", id],
    queryFn: () => api<BookingSlip>(`booking-slips/${id}`),
  });
  const s = q.data;

  if (q.isError)
    return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!s)
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-1/2" />
        <Skeleton className="h-96" />
      </div>
    );

  return (
    <>
      <PageHeader
        back={{ href: "/admin/booking-slips", label: "Booking slips" }}
        title={
          <span>
            Slip <span className="font-mono text-saffron-600">{s.slip_no}</span>{" "}
            · {s.customer_name}
          </span>
        }
        description={s.tour_name}
      />
      {/* Remount when the saved version changes so the form starts from it. */}
      <BookingSlipForm key={s.updated_at} slip={s} />
    </>
  );
}
