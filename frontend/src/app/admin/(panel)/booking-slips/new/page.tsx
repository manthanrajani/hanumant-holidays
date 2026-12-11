"use client";

import { BookingSlipForm } from "@/components/admin/BookingSlipForm";
import { PageHeader } from "@/components/admin/ui";

export default function NewBookingSlipPage() {
  return (
    <>
      <PageHeader
        back={{ href: "/admin/booking-slips", label: "Booking slips" }}
        title="New booking"
        description="Fill in the customer, tour and payments. The bill is ready as soon as you save."
      />
      <BookingSlipForm />
    </>
  );
}
