import type { Metadata } from "next";
import { LegalPage } from "@/components/layout/LegalPage";

export const metadata: Metadata = { title: "Terms & Conditions", alternates: { canonical: "/terms" } };

export default function TermsPage() {
  return (
    <LegalPage title="Terms & conditions">
      <p>By booking with Hanumant Holidays you agree to the following terms.</p>
      <h2>Bookings & payments</h2>
      <ul>
        <li>A booking is confirmed on receipt of 25% of the tour cost; 50% is due 45 days and the balance 21 days before departure.</li>
        <li>Prices are per person in INR on twin sharing unless stated, and exclude 5% GST and TCS where applicable.</li>
      </ul>
      <h2>Itinerary changes</h2>
      <p>Itineraries may change due to weather, road conditions, government orders or other events beyond our control. We will always offer the best possible alternative.</p>
      <h2>Travel documents</h2>
      <p>Travellers are responsible for valid ID, passports and visas. We assist with visa applications but approval rests with the embassy.</p>
    </LegalPage>
  );
}
