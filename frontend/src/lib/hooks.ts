"use client";

import { useEffect, useState } from "react";

export interface MonthOption {
  value: string;
  label: string;
  short: string;
}

/** Next 12 months, computed after mount so pages stay statically prerenderable. */
export function useUpcomingMonths(n = 12) {
  const [months, setMonths] = useState<MonthOption[]>([]);
  useEffect(() => {
    const start = new Date();
    const out: MonthOption[] = [];
    for (let i = 0; i < n; i++) {
      const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
      out.push({
        value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
        label: d.toLocaleString("en-IN", { month: "long", year: "numeric" }),
        short: d.toLocaleString("en-IN", { month: "short" }),
      });
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMonths(out);
  }, [n]);
  return months;
}

export function useScrolled(threshold = 80) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > threshold);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [threshold]);
  return scrolled;
}
