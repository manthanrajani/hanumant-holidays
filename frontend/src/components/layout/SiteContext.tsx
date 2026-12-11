"use client";

import { createContext, use, type ReactNode } from "react";
import { defaultSite, type SiteSettings } from "@/lib/site";

const SiteContext = createContext<SiteSettings>(defaultSite);

/** Shares the live site settings (from the API) with client components. */
export function SiteProvider({ value, children }: { value: SiteSettings; children: ReactNode }) {
  return <SiteContext value={value}>{children}</SiteContext>;
}

/** Contact details, socials and trust numbers as edited in Admin → Site settings. */
export function useSite() {
  return use(SiteContext);
}
