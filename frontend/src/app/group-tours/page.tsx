import type { Metadata } from "next";
import { GroupDepartures } from "@/components/home/GroupDepartures";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { ThemeLanding } from "@/components/tours/ThemeLanding";
import { getGroupDepartures } from "@/lib/api";
import { IMG } from "@/lib/data/images";

export const metadata: Metadata = {
  title: "Group Tours – Fixed Departures with Tour Manager",
  description: "Fixed-departure group tours across India and abroad with a tour manager, Maharaj-cooked pure veg & Jain food and all-inclusive pricing.",
  alternates: { canonical: "/group-tours" },
};

export default async function GroupToursPage() {
  const deps = await getGroupDepartures();
  return (
    <ThemeLanding
      filters={{ tour_type: "group" }}
      image={IMG.ladakh}
      crumb="Group tours"
      title="Group tours with"
      script="family warmth"
      subtitle="Travel with like-minded families, a dedicated tour manager and our own Maharaj cooking pure veg & Jain meals."
      perks={["Tour manager throughout", "Pure veg & Jain food", "All-inclusive pricing", "Women & senior specials"]}
      listTitle="All group tours"
    >
      <section className="section bg-sand-100">
        <div className="container-x">
          <SectionHeading eyebrow="Departure calendar" title="Pick your month" subtitle="Live seat availability. Popular dates sell out 4–6 weeks ahead." />
          <GroupDepartures departures={deps} limit={20} />
        </div>
      </section>
    </ThemeLanding>
  );
}
