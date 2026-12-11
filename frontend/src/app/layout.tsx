import type { Metadata, Viewport } from "next";
import { Allura, Fraunces, Kaushan_Script, Plus_Jakarta_Sans } from "next/font/google";
import { site } from "@/lib/site";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-jakarta", display: "swap" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap", axes: ["opsz"] });
const allura = Allura({ subsets: ["latin"], weight: "400", variable: "--font-allura", display: "swap" });
// Bold brush script for the "Holidays" wordmark, close to the logo artwork.
const kaushan = Kaushan_Script({ subsets: ["latin"], weight: "400", variable: "--font-kaushan", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: "Hanumant Holidays – Tour Packages, Group Tours & Yatras",
    template: "%s | Hanumant Holidays",
  },
  description:
    "Handcrafted holiday packages across India and the world. Kashmir, Kerala, Char Dham, Ladakh, Nepal, Dubai, Bali, Thailand and more, with pure veg & Jain food, expert tour managers and no hidden costs.",
  keywords: ["tour packages", "group tours", "char dham yatra", "kashmir tour", "honeymoon packages", "travel agency Gujarat"],
  openGraph: {
    type: "website",
    siteName: site.name,
    locale: "en_IN",
    images: [{ url: "/brand/logo-640.webp", width: 640, height: 640 }],
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#0b2a43",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${jakarta.variable} ${fraunces.variable} ${allura.variable} ${kaushan.variable}`}>
      <head>
        <link rel="preconnect" href="https://images.unsplash.com" crossOrigin="" />
        <link rel="dns-prefetch" href="https://images.unsplash.com" />
      </head>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
