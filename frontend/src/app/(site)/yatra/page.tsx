import type { Metadata } from "next";
import { ThemeLanding } from "@/components/tours/ThemeLanding";
import { IMG } from "@/lib/data/images";

export const metadata: Metadata = {
  title: "Yatra & Pilgrimage Tours – Char Dham, Kedarnath, Tirupati, Pashupatinath",
  description: "Char Dham, Do Dham, Tirupati Balaji and Pashupatinath in Nepal, with comfortable stays, satvik and Jain food, darshan help and helicopter options.",
  alternates: { canonical: "/yatra" },
};

export default function YatraPage() {
  return (
    <ThemeLanding
      filters={{ theme: "pilgrimage" }}
      image={IMG.kedarnath}
      crumb="Yatra"
      title="Sacred yatras, planned with"
      script="shraddha"
      subtitle="Comfortable, well-paced pilgrimages for every age, with a tour manager, satvik & Jain food and darshan assistance."
      perks={["Satvik & Jain meals", "Doctor on call", "Helicopter options", "Senior-citizen friendly"]}
      listTitle="Yatra packages"
    />
  );
}
