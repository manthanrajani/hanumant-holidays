import { CountUp } from "@/components/motion/CountUp";
import { Stagger, StaggerItem } from "@/components/motion/Reveal";
import { getSiteSettings } from "@/lib/api";

export async function StatsStrip() {
  const site = await getSiteSettings();
  return (
    <section aria-label="Hanumant Holidays in numbers" className="container-x pt-14 md:pt-20">
      <Stagger className="grid grid-cols-2 gap-y-10 md:grid-cols-5">
        {site.stats.map((s) => (
          <StaggerItem key={s.label} className="text-center md:border-r md:border-sand-200">
            <p className="font-display text-4xl font-semibold text-navy-900 md:text-5xl">
              <CountUp to={s.value} suffix={s.suffix} />
            </p>
            <p className="mt-2 text-sm font-medium text-ink-500">{s.label}</p>
          </StaggerItem>
        ))}
        <StaggerItem className="col-span-2 text-center md:col-span-1">
          <p className="font-display text-4xl font-semibold text-navy-900 md:text-5xl">
            <CountUp to={site.googleRating} decimals={1} />
            <span className="text-gold-400">★</span>
          </p>
          <p className="mt-2 text-sm font-medium text-ink-500">Google rating</p>
        </StaggerItem>
      </Stagger>
    </section>
  );
}
