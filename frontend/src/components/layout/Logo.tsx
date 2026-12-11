import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({ light, className }: { light?: boolean; className?: string }) {
  return (
    <Link href="/" className={cn("group flex items-center gap-2.5", className)}>
      <span className="relative size-12 shrink-0 overflow-hidden rounded-full bg-white shadow-soft ring-1 ring-black/5 transition-transform duration-500 group-hover:rotate-[-8deg] md:size-14">
        <Image src="/brand/logo-160.webp" alt="" fill sizes="56px" unoptimized className="scale-[1.12] object-cover" />
      </span>
      <span className="leading-none">
        <span
          className={cn(
            "font-display block text-[1.15rem] font-semibold uppercase tracking-[0.08em] transition-colors md:text-[1.3rem]",
            light ? "text-white" : "text-navy-900",
          )}
        >
          Hanumant
        </span>
        <span className="font-script -mt-0.5 block text-[1.35rem] text-saffron-500 md:text-[1.5rem]">Holidays</span>
      </span>
    </Link>
  );
}
