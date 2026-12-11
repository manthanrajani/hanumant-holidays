import { cn } from "@/lib/utils";

type Variant = "primary" | "navy" | "outline" | "ghost" | "white" | "whatsapp";
type Size = "sm" | "md" | "lg";

const base =
  "relative inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition-all duration-300 ease-[cubic-bezier(.22,1,.36,1)] disabled:pointer-events-none disabled:opacity-50 active:scale-[0.97]";

const variants: Record<Variant, string> = {
  primary:
    "bg-gradient-to-r from-saffron-500 to-saffron-600 text-white shadow-[0_8px_24px_-8px_rgb(242_140_40/0.7)] hover:shadow-[0_14px_32px_-8px_rgb(242_140_40/0.8)] hover:-translate-y-0.5",
  navy: "bg-navy-900 text-white hover:bg-navy-800 shadow-soft hover:-translate-y-0.5",
  outline: "border border-navy-900/15 bg-white text-navy-900 hover:border-navy-900/40 hover:bg-navy-50",
  ghost: "text-navy-900 hover:bg-navy-900/5",
  white: "bg-white text-navy-900 hover:bg-sand-100 shadow-soft hover:-translate-y-0.5",
  whatsapp: "bg-[#25D366] text-white hover:bg-[#1ebe5a] hover:-translate-y-0.5 shadow-[0_8px_24px_-8px_rgb(37_211_102/0.6)]",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-4 text-sm",
  md: "h-11 px-6 text-[0.95rem]",
  lg: "h-14 px-8 text-base",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}
