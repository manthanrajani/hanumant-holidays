import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { cn, formatINR, unsplash } from "@/lib/utils";

export function DestinationTile({
  slug,
  name,
  area,
  image,
  count,
  fromPrice,
  className,
  sizes = "(min-width: 1024px) 25vw, 50vw",
  big,
}: {
  slug: string;
  name: string;
  area: string;
  image: string;
  count: number;
  fromPrice?: number | null;
  className?: string;
  sizes?: string;
  big?: boolean;
}) {
  return (
    <Link
      href={`/destinations/${slug}`}
      className={cn("group relative isolate block overflow-hidden rounded-[var(--radius-card)] bg-navy-900", className)}
    >
      <Image
        src={unsplash(image, big ? 1200 : 700)}
        alt={`${name}, ${area}`}
        fill
        sizes={sizes}
        className="-z-10 object-cover transition-transform duration-[1.4s] ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-[1.08]"
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-navy-950/90 via-navy-950/20 to-transparent transition-opacity duration-500 group-hover:from-navy-950/95" />
      <div className="flex h-full flex-col justify-end p-5 md:p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-saffron-400">{area}</p>
        <div className="flex items-end justify-between gap-3">
          <h3 className={cn("font-display font-semibold leading-tight text-white", big ? "text-3xl md:text-4xl" : "text-2xl")}>{name}</h3>
          <span className="grid size-10 shrink-0 translate-y-2 place-items-center rounded-full bg-white text-navy-900 opacity-0 transition-all duration-500 group-hover:translate-y-0 group-hover:opacity-100">
            <ArrowUpRight className="size-5" />
          </span>
        </div>
        <div className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-500 group-hover:grid-rows-[1fr]">
          <p className="overflow-hidden text-sm text-white/80">
            <span className="block pt-1">
              {count} {count === 1 ? "package" : "packages"}
              {fromPrice ? ` · from ${formatINR(fromPrice)}` : ""}
            </span>
          </p>
        </div>
      </div>
    </Link>
  );
}
