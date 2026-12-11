import { Footer } from "@/components/layout/Footer";
import { FloatingActions } from "@/components/layout/FloatingActions";
import { Header } from "@/components/layout/Header";
import { Providers } from "@/components/motion/Providers";
import { SiteProvider } from "@/components/layout/SiteContext";
import {
  getDestinations,
  getFeaturedPackages,
  getSiteSettings,
} from "@/lib/api";
import type { SiteSettings } from "@/lib/site";

function travelAgencyLd(site: SiteSettings) {
  return {
    "@context": "https://schema.org",
    "@type": "TravelAgency",
    name: site.name,
    url: site.url,
    logo: `${site.url}/brand/logo-640.webp`,
    telephone: site.phone,
    email: site.email,
    address: {
      "@type": "PostalAddress",
      streetAddress: site.address,
      addressCountry: "IN",
    },
    aggregateRating: {
      "@type": "AggregateRating",
      ratingValue: site.googleRating,
      reviewCount: site.googleReviews,
    },
    sameAs: Object.values(site.socials).filter(Boolean),
  };
}

/** Public website chrome: header, footer, floating actions, smooth scroll. The admin panel has its own layout. */
export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const [destinations, featured, site] = await Promise.all([
    getDestinations(),
    getFeaturedPackages(),
    getSiteSettings(),
  ]);
  const f = featured.featured_of_month;

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:font-semibold focus:text-navy-900"
      >
        Skip to content
      </a>
      <SiteProvider value={site}>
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
            featured={
              f
                ? {
                    slug: f.slug,
                    title: f.title,
                    image: f.image,
                    base_price: f.base_price,
                    duration_days: f.duration_days,
                    duration_nights: f.duration_nights,
                  }
                : null
            }
          />
          <main id="main">{children}</main>
          <Footer />
          <FloatingActions />
        </Providers>
      </SiteProvider>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(travelAgencyLd(site)),
        }}
      />
    </>
  );
}
