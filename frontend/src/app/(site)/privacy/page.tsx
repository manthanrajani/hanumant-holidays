import type { Metadata } from "next";
import { LegalPage } from "@/components/layout/LegalPage";
import { getSiteSettings } from "@/lib/api";

export const metadata: Metadata = { title: "Privacy Policy", alternates: { canonical: "/privacy" } };

export default async function PrivacyPage() {
  const site = await getSiteSettings();
  return (
    <LegalPage title="Privacy policy">
      <p>Hanumant Holidays respects your privacy. This policy explains what we collect, why, and the choices you have, in line with the Digital Personal Data Protection Act, 2023.</p>
      <h2>What we collect</h2>
      <ul>
        <li>Contact details you share in enquiry or booking forms (name, phone, email, city).</li>
        <li>Traveller details needed to book hotels, flights and permits (names, age, ID where required).</li>
        <li>Basic usage data (pages visited, device type) to improve the website.</li>
      </ul>
      <h2>How we use it</h2>
      <p>Only to plan, quote and operate your trip, to send booking updates by email, SMS or WhatsApp, and, if you opt in, to share offers. We never sell your data.</p>
      <h2>Your rights</h2>
      <p>You can ask us to access, correct or delete your data at any time by writing to {site.email}.</p>
    </LegalPage>
  );
}
