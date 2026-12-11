import type { Metadata } from "next";
import { ThemeLanding } from "@/components/tours/ThemeLanding";
import { IMG } from "@/lib/data/images";

export const metadata: Metadata = {
  title: "Honeymoon Packages – Kashmir, Bali, Maldives, Kerala & more",
  description: "Romantic honeymoon packages with candle-light dinners, flower decoration, private pool villas and handpicked stays.",
  alternates: { canonical: "/honeymoon" },
};

export default function HoneymoonPage() {
  return (
    <ThemeLanding
      filters={{ theme: "honeymoon" }}
      image={IMG.maldives}
      crumb="Honeymoon"
      title="Honeymoons made"
      script="magical"
      subtitle="Private villas, candle-light dinners and the most romantic corners of India and the world, all planned around the two of you."
      perks={["Candle-light dinner", "Bed decoration & cake", "Private transfers", "Couple-friendly stays"]}
      listTitle="Honeymoon packages"
    />
  );
}
