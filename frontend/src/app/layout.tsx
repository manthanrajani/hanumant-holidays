import type { Metadata, Viewport } from "next";
import { Allura, Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import { Footer } from "@/components/layout/Footer";
import { FloatingActions } from "@/components/layout/FloatingActions";
import { Header } from "@/components/layout/Header";
import { Providers } from "@/components/motion/Providers";
import { getDestinations, getFeaturedPackages } from "@/lib/api";
import { site } from "@/lib/site";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-jakarta", display: "swap" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap", axes: ["opsz"] });
const allura = Allura({ subsets: ["latin"], weight: "400", variable: "--font-allura", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: "Hanumant Holidays – Tour Packages, Group Tours & Yatras",
    template: "%s | Hanumant Holidays",
  },
  description:
    "Handcrafted holiday packages across India and the world. Kashmir, Kerala, Char Dham, Dubai, Bali, Europe and more, with pure veg & Jain food, expert tour managers and no hidden costs.",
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

const travelAgencyLd = {
  "@context": "https://schema.org",
  "@type": "TravelAgency",
  name: site.name,
  url: site.url,
  logo: `${site.url}/brand/logo-640.webp`,
  telephone: site.phone,
  email: site.email,
  address: { "@type": "PostalAddress", streetAddress: site.address, addressCountry: "IN" },
  aggregateRating: { "@type": "AggregateRating", ratingValue: site.googleRating, reviewCount: site.googleReviews },
  sameAs: Object.values(site.socials),
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [destinations, featured] = await Promise.all([getDestinations(), getFeaturedPackages()]);
  const f = featured.featured_of_month;

  return (
    <html lang="en-IN" className={`${jakarta.variable} ${fraunces.variable} ${allura.variable}`}>
      <head>
        <link rel="preconnect" href="https://images.unsplash.com" crossOrigin="" />
        <link rel="dns-prefetch" href="https://images.unsplash.com" />
      </head>
      <body className="min-h-dvh">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:font-semibold focus:text-navy-900"
        >
          Skip to content
        </a>
        <Providers>
          <Header
            destinations={destinations.map((d) => ({
              slug: d.slug,
              name: d.name,
              area: d.area,
              image: d.image,
              region: d.region,
              package_count: d.package_count,
              from_price: d.from_price,
            }))}
            featured={{
              slug: f.slug,
              title: f.title,
              image: f.image,
              base_price: f.base_price,
              duration_days: f.duration_days,
              duration_nights: f.duration_nights,
            }}
          />
          <main id="main">{children}</main>
          <Footer />
          <FloatingActions />
        </Providers>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(travelAgencyLd) }} />
      </body>
    </html>
  );
}
