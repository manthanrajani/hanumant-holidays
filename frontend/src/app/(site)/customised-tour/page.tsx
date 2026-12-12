import { Clock, Headset, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { TripPlanner } from "@/components/forms/TripPlanner";
import { PageHero } from "@/components/layout/PageHero";
import { getDestinations } from "@/lib/api";
import { IMG } from "@/lib/data/images";

export const metadata: Metadata = {
  title: "Customized Tour – Design Your Own Holiday",
  description: "Design your own holiday in 6 quick steps. Get 2–3 tailored itineraries from a Hanumant Holidays expert within hours, free.",
  alternates: { canonical: "/customised-tour" },
};

export default async function CustomTourPage() {
  const destinations = await getDestinations();
  return (
    <>
      <PageHero
        image={IMG.himachal}
        crumbs={[{ label: "Home", href: "/" }, { label: "Customized tour" }]}
        title="Design your"
        script="dream holiday"
        subtitle="Six quick steps. No obligation. Your personal travel expert will reply with tailored options within a few hours."
      >
        <ul className="mt-8 flex flex-wrap gap-6 text-sm text-white/85">
          <li className="flex items-center gap-2">
            <Clock className="size-4 text-saffron-400" /> Takes 60 seconds
          </li>
          <li className="flex items-center gap-2">
            <Headset className="size-4 text-saffron-400" /> Real human expert
          </li>
          <li className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-saffron-400" /> 100% free, no spam
          </li>
        </ul>
      </PageHero>
      <section className="container-x relative z-10 -mt-10 pb-24">
        <TripPlanner destinations={destinations.map((d) => ({ slug: d.slug, name: d.name, image: d.image, region: d.region }))} />
      </section>
    </>
  );
}
