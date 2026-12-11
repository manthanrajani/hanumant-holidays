import type { Metadata } from "next";
import { LegalPage } from "@/components/layout/LegalPage";

export const metadata: Metadata = { title: "Cancellation Policy", alternates: { canonical: "/cancellation-policy" } };

export default function CancellationPage() {
  return (
    <LegalPage title="Cancellation policy">
      <p>Cancellation requests must be sent in writing (email or WhatsApp) and are effective from the date we receive them.</p>
      <h2>Charges (per person)</h2>
      <ul>
        <li>45 days or more before departure: booking amount retained.</li>
        <li>30 – 44 days: 25% of the tour cost.</li>
        <li>15 – 29 days: 50% of the tour cost.</li>
        <li>0 – 14 days or no-show: 100% of the tour cost.</li>
      </ul>
      <h2>Flights, visas & special services</h2>
      <p>Airline tickets, visa fees, helicopter bookings and peak-season hotel deposits follow the supplier&apos;s own rules and may be non-refundable.</p>
      <h2>Refunds</h2>
      <p>Eligible refunds are processed to the original payment method within 14 working days.</p>
    </LegalPage>
  );
}
