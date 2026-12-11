import { Reveal } from "@/components/motion/Reveal";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export function SectionHeading({
  eyebrow,
  title,
  script,
  subtitle,
  action,
  align = "left",
  dark,
}: {
  eyebrow: string;
  title: ReactNode;
  script?: string;
  subtitle?: string;
  action?: ReactNode;
  align?: "left" | "center";
  dark?: boolean;
}) {
  return (
    <div
      className={cn(
        "mb-10 flex flex-col gap-6 md:mb-14",
        align === "center" ? "items-center text-center" : "md:flex-row md:items-end md:justify-between",
      )}
    >
      <Reveal className={cn("max-w-2xl", align === "center" && "mx-auto")}>
        <span className={cn("eyebrow", dark && "text-saffron-400")}>{eyebrow}</span>
        <h2 className={cn("h-section mt-3 text-balance", dark && "text-white")}>
          {title}
          {script && (
            <span className="font-script ml-2 inline-block -rotate-2 text-[1.15em] font-normal text-saffron-500">{script}</span>
          )}
        </h2>
        {subtitle && <p className={cn("mt-4 text-lg leading-relaxed", dark ? "text-white/70" : "text-ink-700")}>{subtitle}</p>}
      </Reveal>
      {action && <Reveal delay={0.1}>{action}</Reveal>}
    </div>
  );
}
