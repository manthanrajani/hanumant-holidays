# Hanumant Holidays: Frontend Build Prompt (Next.js)

> Copy this whole file into your AI coding assistant (Claude Code, Cursor, etc.) as the task brief.
> The backend is a separate FastAPI service described in `BACKEND_PROMPT.md`. The API contract in section 9 must match it.

---

## 1. Role and goal

You are a senior frontend engineer and product designer. Build the complete production frontend for **Hanumant Holidays**, an Indian travel agency that sells domestic and international holiday packages, group tours, pilgrimages (yatras), honeymoon trips and customised tours.

The site must be clearly better than these three competitors:

| Reference | What to take | What to avoid |
|---|---|---|
| heenatours.in | Destination, duration and month search near the hero. Quick-enquiry form that gives a reference ID. Pre-filled WhatsApp links. Trust stats strip and accreditation logos. "Featured tour of the month". Clear pure-veg / Jain food positioning. | Cluttered mega-menu, two enquiry forms on one page, long unfiltered testimonials, "Loading..." splash, price units that aren't clear |
| kinghillstravels.com | Clean hero with two CTAs (India / International). Card layout: duration badge, route line, struck-through old price beside the current price. Group / Personal / Customised segments. FAQ accordion. Blog section for SEO. | No self-serve booking, cards with no inclusions or departure info, no WhatsApp, a search box with no filters |
| vivantaholiday.com | Modern visual style | Fully client-rendered page that search engines and slow phones see as empty. Every page here must be server-rendered. |

**Target quality:** looks like a premium travel brand (think Airbnb-level polish with Indian warmth), Lighthouse 95+ on mobile for Performance, Accessibility, Best Practices and SEO, and smooth 60fps animations.

---

## 2. Tech stack (use exactly this)

- **Next.js 15+ (App Router)** with **TypeScript** in strict mode, React Server Components by default
- **Tailwind CSS v4** plus **shadcn/ui** (Radix primitives) for accessible components
- **Motion** (`motion/react`, formerly Framer Motion) for component and page animation
- **Lenis** for smooth scrolling (turn it off when the user prefers reduced motion)
- **GSAP + ScrollTrigger**, used only for the 2–3 hero/scroll storytelling moments
- **Embla Carousel** for sliders (light, touch-friendly)
- **TanStack Query** for client-side data (search filters, enquiry status, admin)
- **React Hook Form + Zod** for every form; share the Zod schemas with the API types
- **next/image** for all images (AVIF/WebP, `sizes`, blur placeholders); **next/font** for fonts
- **nuqs** to keep search and filter state in the URL
- **lucide-react** icons
- **Sonner** for toasts
- ESLint, Prettier, Husky and lint-staged; Vitest + Testing Library for units; Playwright for end-to-end tests

Package manager: `pnpm`. Node 20+.

---

## 3. Brand and design system

### Brand idea
"Strength, devotion, trust." Hanumant symbolises devotion and the strength to make the journey safe. The tone is warm, premium and reassuring, never loud.

### Colour tokens (define as CSS variables in Tailwind `@theme`)
```
--color-saffron-500:  #F26B1D   /* primary CTA, highlights */
--color-saffron-600:  #D9560F   /* hover */
--color-maroon-800:   #6B1E1E   /* headings on light, deep accents */
--color-gold-400:     #E9B44C   /* badges, stars, thin rules */
--color-ink-900:      #14110F   /* body text, dark sections */
--color-sand-50:      #FBF7F1   /* page background */
--color-sand-100:     #F4ECE0   /* cards / alt sections */
--color-teal-600:     #0F766E   /* "international" accent, success */
```
- Light theme is the default. Dark sections (ink-900) are used for contrast bands: stats, footer, the "Why us" block.
- Gradients: saffron→gold for CTAs only; ink→transparent overlays on hero images.
- Every text/background pair must pass WCAG AA contrast.

### Typography
- Display: **"Fraunces"** or **"Playfair Display"** (serif, for headings: premium feel)
- Body/UI: **"Inter"** or **"Plus Jakarta Sans"**
- Hindi/Devanagari accent lines (optional): **"Tiro Devanagari Hindi"**
- Fluid type scale with `clamp()`: H1 40→72px, H2 30→48px, body 16→18px.

### Layout and shape
- 12-column grid, max width 1280px, 24px gutters, section padding 96px desktop / 64px mobile
- Radius: 20px cards, 999px pills, 12px inputs
- Soft layered shadows (`0 1px 2px rgba(0,0,0,.04), 0 8px 24px rgba(20,17,15,.08)`)
- Generous white space; photography carries the design

### Logo
Use an SVG placeholder wordmark "Hanumant Holidays" with a small mace (gada) / flag motif. Keep it in `/public/brand/` so it can be swapped later.

---

## 4. Animation and motion rules ("next level" but fast)

Motion must feel expensive and must not slow the page down.

1. **Hero:** full-bleed video or a Ken Burns image slideshow (muted, `playsInline`, poster image is the LCP element, video loads after first paint). Headline reveals word by word (stagger 60ms). The search card floats up with a spring.
2. **Scroll reveals:** sections fade and rise 24px on entering the viewport (`whileInView`, `once: true`, 0.5s, ease `[0.22, 1, 0.36, 1]`). Grid children stagger 80ms.
3. **Destination tiles:** image scales to 1.06 on hover, a gradient overlay deepens, and the title slides up to show "X packages →".
4. **Package cards:** lift 6px with the shadow growing on hover; wishlist heart animates (scale pop) when tapped.
5. **Stats strip:** numbers count up once when visible.
6. **Parallax storytelling (GSAP):** one "Journey" section where a dotted route line draws itself across an India map as the user scrolls, with pins popping in (Kashmir → Rajasthan → Kerala → Char Dham).
7. **Page transitions:** a quick shared fade/slide using the View Transitions API (`next-view-transitions`) or Motion `AnimatePresence`; the package card image morphs into the detail page hero (shared element).
8. **Micro-interactions:** magnetic primary buttons, animated underline on nav links, sticky header that shrinks and gains a blur backdrop after 80px of scrolling.
9. **Testimonials:** auto-playing marquee that pauses on hover/focus.
10. **Skeleton loaders** with a shimmer for every async block. Never use a full-page "Loading..." splash.

**Hard rules:**
- Animate only `transform` and `opacity`.
- Respect `prefers-reduced-motion`: turn off parallax, Lenis, the marquee and count-ups, and keep simple fades.
- Load GSAP and Lenis dynamically, only on pages that use them.
- No layout shift from animations (CLS < 0.05).

---

## 5. Performance budget (must pass)

| Metric | Target (mobile, 4G) |
|---|---|
| LCP | < 2.0s |
| INP | < 150ms |
| CLS | < 0.05 |
| First-load JS (home) | < 150 KB gzipped |
| Lighthouse (all four) | ≥ 95 |

How:
- Server Components by default; use `"use client"` only for interactive leaves.
- **ISR / cache tags:** package, destination and blog pages are statically generated with `revalidate` and on-demand revalidation through `/api/revalidate` (the backend calls it when the admin edits content).
- `next/image` with explicit `sizes`, `priority` only on the hero image, and blur data URLs from the API.
- Fonts through `next/font` with `display: swap` and subsetting.
- Dynamic `import()` for the map, GSAP, the gallery lightbox, the chat widget and admin charts.
- Stream slow sections with `<Suspense>`.
- Prefetch package links on hover/viewport (default `<Link>` behaviour).
- Lazy-load third-party scripts (analytics, chat) with `next/script strategy="lazyOnload"`.
- Bundle analyzer in CI; fail the build if the home page JS goes over budget.

---

## 6. Site map and pages

```
/                               Home
/tours                          All tours (search + filters)
/tours/[slug]                   Package detail
/destinations                   All destinations (India | International tabs)
/destinations/[slug]            Destination landing (packages, best time, highlights)
/group-tours                    Fixed-departure group tours (calendar view)
/yatra                          Pilgrimages: Char Dham, Do Dham, Kedarnath, Vaishno Devi, Kailash…
/honeymoon                      Honeymoon packages
/customised-tour                Multi-step "Plan my trip" builder
/offers                         Deals / early-bird / last-minute
/blog, /blog/[slug]             Travel guides (SEO)
/about                          Story, team, accreditations
/reviews                        All testimonials with filters + photo reviews
/gallery                        Traveller photo gallery (masonry + lightbox)
/contact                        Branches, map, form, WhatsApp
/enquiry/[referenceId]          Enquiry status / thank-you page
/booking/[packageSlug]          Booking flow (select departure → travellers → pay deposit)
/booking/success, /booking/failed
/account                        (phase 2) My trips, wishlist, documents (OTP login)
/wishlist                       Saved packages (localStorage, then synced when logged in)
/privacy, /terms, /cancellation-policy, /faq
/admin/*                        Admin panel (see section 8)
not-found.tsx, error.tsx, loading.tsx for every segment
```

---

## 7. Page specifications

### 7.1 Header (global)
- Transparent over the hero, then solid with a blur backdrop after scrolling.
- Logo | India ▾ | International ▾ | Group Tours | Yatra | Honeymoon | Customise | Blog | **Enquire Now** (saffron button) | phone icon | wishlist heart with count.
- **Mega-menu**, kept clean: at most 3 columns. Left column lists regions, the middle shows destination thumbnails, and the right shows a "Featured tour this month" card. Open it on hover with a 120ms delay and on keyboard focus.
- Mobile: a full-screen sheet with accordions and big tap targets, plus sticky bottom actions (Call · WhatsApp · Enquire).
- Thin top bar: phone, email, "Pure Veg & Jain food on group tours", and an INR currency badge.

### 7.2 Home (in this order)
1. **Hero**: video or slideshow. Headline: "Journeys Made with Devotion." Subtext, then two CTAs: "Explore India" / "Explore International".
2. **Smart search card** overlapping the hero bottom, with tabs: *Packages | Group Tours | Yatra | Customise*. Fields: Destination (typeahead with images), Month, Duration (chips: 3–5, 6–8, 9–12, 12+ days), Budget slider, Travellers. "Search" goes to `/tours?…`.
3. **Trust strip**: animated counters (Happy travellers · Years · Destinations · Tours run · 24×7 on-tour support · Google rating ★).
4. **Trending packages**: horizontal Embla carousel of package cards.
5. **Explore India**: bento grid of state tiles (big tiles for Kashmir, Rajasthan, Kerala, Himachal; small ones for the rest).
6. **Theme picker**: round icon chips: Honeymoon, Family, Pilgrimage, Adventure, Beach, Hill station, Wildlife, Senior citizen, Women-only, Corporate/MICE, School tours.
7. **Journey storytelling section** (GSAP India map route draw).
8. **International destinations**: country tiles with a flag chip and a "from ₹X" label.
9. **Upcoming group departures**: a month selector and a list of dates with "Seats left: 6" urgency badges.
10. **Why Hanumant Holidays**: 6 cards: Pure veg/Jain food, Experienced tour managers, No hidden costs, 24×7 support, Easy EMI, Customisable. Dark ink section.
11. **Yatra spotlight**: Char Dham / Kedarnath / Vaishno Devi with helicopter option badges.
12. **Testimonials**: marquee of short cards (name, city, tour, star rating, photo, 2-line quote, "Read more" opens a modal). Show the Google review score.
13. **Accreditation and partner logos** (IATA, TAFI, Ministry of Tourism, etc.), greyscale, turning colour on hover.
14. **Instagram/gallery strip**.
15. **FAQ accordion** (6–8 questions, with FAQ JSON-LD).
16. **Latest blog posts** (3 cards).
17. **Newsletter + WhatsApp community CTA band**.
18. **Footer**: 5 columns (Company, Tours, Yatra, Destinations, Support), branches, social links, payment badges, GST/registration number, copyright.

**Global floating elements:** a WhatsApp button (pre-filled "Hi Hanumant Holidays, I'm interested in …" using the current page), a "Quick Enquiry" side tab that opens a drawer, a scroll-to-top button, and (phase 2) an AI trip-assistant chat.

### 7.3 Package card (one reusable component, three sizes)
- Image (16:10) with a blur placeholder and a wishlist heart
- Badges: duration ("6D / 5N"), category (Group / Yatra / Honeymoon), "Bestseller" / "Few seats left"
- Title, plus the route line ("Srinagar · Gulmarg · Pahalgam · Sonmarg")
- Icon row of inclusions: Hotel · Meals · Transfers · Sightseeing · Flights (greyed out if not included)
- Rating ★ 4.8 (120)
- Price: ~~₹24,999~~ **₹19,999** "per person, twin sharing" (the unit is always shown), plus "EMI from ₹1,667/mo"
- Next departure date chip
- Two actions: "View details" (primary) and a WhatsApp icon button

### 7.4 Tours listing `/tours`
- Desktop: left filter sidebar. Mobile: bottom sheet. Filters: Destination, Region (India/International), Theme, Duration, Budget range, Month of departure, Tour type (Group/Private/Customisable), Meal type (Veg/Jain), Rating.
- Sort: Popular, Price ↑↓, Duration, Newest.
- All filters live in the URL (nuqs), so links can be shared and work with the back button.
- Results count, active-filter chips with a "Clear all" button, a grid/list toggle.
- Infinite scroll or "Load more" with skeletons.
- Empty state with a "Get a custom quote" CTA.

### 7.5 Package detail `/tours/[slug]`
- **Hero gallery**: 1 large + 4 small images, "View all photos" opens a lightbox with swipe and zoom. Shared-element transition from the card.
- Sticky **booking sidebar** (desktop) / sticky **bottom bar** (mobile): price, departure date picker (only available dates, seats left), traveller count (adults/children/infants), a live price total, **Book Now** (deposit), **Send Enquiry**, WhatsApp, call.
- Sticky in-page tab nav: Overview · Itinerary · Inclusions · Hotels · Dates & Prices · Policies · Reviews · FAQ.
- **Overview**: highlights as icon bullets, a route map (static map image by default; interactive map loaded only on click).
- **Itinerary**: a vertical timeline with day-by-day accordions (Day 1 title, description, meals icons, overnight stay, optional activities). "Expand all" and "Download PDF itinerary" buttons.
- **Inclusions / Exclusions**: two columns with ✓ / ✕ icons.
- **Hotels**: a per-city table with hotel name, category stars and an "or similar" note.
- **Dates & Prices**: a table or calendar of departures: date, price per person (twin/triple/single/child), seats left, status.
- **Policies**: cancellation slabs, payment schedule, terms.
- **Reviews**: rating summary bars and paginated reviews.
- **FAQ** and **Similar packages** carousel.
- JSON-LD: `TouristTrip`, `Product` with `Offer`, `BreadcrumbList`, `FAQPage`, `AggregateRating`.

### 7.6 Destination page `/destinations/[slug]`
Hero with name and tagline, quick facts (best time, ideal duration, nearest airport, weather widget), a "Top things to do" carousel, a packages grid filtered to this destination, a travel tips section, linked blog posts and an FAQ.

### 7.7 Group tours `/group-tours`
Month tabs (next 12 months), a list of departures grouped by tour with a seat-availability bar, filters by region, and badges for "Women special", "Senior citizen special" and "Honeymoon group".

### 7.8 Customised tour builder `/customised-tour`
Multi-step form with a progress bar and animated step transitions:
1. Where? (multi-select destinations, with images)
2. When? (dates or flexible month) and how long?
3. Who? (adults, children with ages, occasion)
4. Style: budget per person, hotel category (3★/4★/5★), meal preference (Veg/Jain/Non-veg), pace
5. Interests (chips)
6. Contact details: name, phone with OTP (phase 2), email, city, preferred contact time

Save progress in localStorage. On submit, call `POST /api/v1/enquiries` with `type: "custom"` and show a reference ID such as `HH-ENQ-2026-00123` on the thank-you page with a "Track on WhatsApp" link.

### 7.9 Enquiry (quick drawer + full form)
Fields: Name*, Mobile* (Indian format validation, +91 default), Email, Destination/package (prefilled from context), Travel month, Travellers, Message. Include a hidden honeypot field and Cloudflare Turnstile. On success, show an animated checkmark, the reference ID and an "Open WhatsApp" button. Only one enquiry form is visible at a time.

### 7.10 Booking flow `/booking/[packageSlug]`
Steps: Departure and room sharing → Traveller details (names, age, gender, ID optional) → Review and price breakup (base, GST 5%, TCS for international where applicable, coupon) → Pay the **deposit or full amount** with **Razorpay** (UPI, cards, netbanking, EMI). Handle success and failure pages, and allow retrying payment. Show trust badges and the cancellation policy before payment.

### 7.11 Other pages
- **About**: story timeline, founders/team cards, accreditations, office photos.
- **Contact**: branch cards with an embedded map (load on click), timings, click-to-call, WhatsApp, form.
- **Blog**: category filter, reading time, table of contents, share buttons, related tours CTA inside the article.
- **Reviews**: filter by tour/rating, photo reviews, Google reviews link.

---

## 8. Admin panel `/admin`

Protected route group (JWT from the FastAPI `/auth/login`, stored in an httpOnly cookie through a Next.js route handler; middleware redirects users who aren't signed in).

- **Dashboard**: enquiries today/week, conversion funnel, bookings and revenue, top packages (Recharts, loaded dynamically).
- **Packages CRUD**: rich form with tabs (basic, itinerary day builder with drag-to-reorder, inclusions, hotels, pricing, departures, gallery upload with drag-drop and reorder, SEO fields, publish toggle).
- **Destinations, Blog (MDX/rich text editor such as Tiptap), Testimonials, FAQs, Offers/Coupons, Banners** CRUD.
- **Enquiries CRM**: table with status pipeline (New → Contacted → Quoted → Won/Lost), assign to staff, notes, follow-up date, one-click WhatsApp/call, CSV export.
- **Bookings**: list, detail, payment status, traveller manifest export.
- **Settings**: contact numbers, WhatsApp number, social links, stats counters, SEO defaults.
- Roles: `admin`, `staff` (staff cannot delete or change settings).

Use shadcn `DataTable` (TanStack Table) with server-side pagination, sorting and search.

---

## 9. API integration (contract with the FastAPI backend)

Base URL from `NEXT_PUBLIC_API_URL` (public) and `API_URL` (server-side). All endpoints are prefixed `/api/v1`.

```
GET  /packages?destination=&region=&theme=&min_days=&max_days=&min_price=&max_price=&month=&tour_type=&sort=&page=&page_size=
GET  /packages/{slug}
GET  /packages/{slug}/departures
GET  /packages/{slug}/similar
GET  /packages/featured            (home: trending, featured-of-month)
GET  /destinations?region=          GET /destinations/{slug}
GET  /themes
GET  /group-departures?month=YYYY-MM&region=
GET  /search/suggest?q=             (typeahead: destinations + packages)
GET  /testimonials?package=&rating=&page=
GET  /faqs?scope=home|package:{id}
GET  /blog?category=&page=          GET /blog/{slug}
GET  /settings/public               (phones, whatsapp, stats, socials)
GET  /offers/active
POST /enquiries                     → { reference_id, status }
GET  /enquiries/{reference_id}/status  (phone last-4 required as query param)
POST /newsletter
POST /bookings                      → { booking_id, razorpay_order_id, amount, key_id }
POST /bookings/{id}/verify-payment
POST /coupons/validate
POST /auth/login | /auth/refresh | /auth/logout | GET /auth/me
/admin/*                            (CRUD, see backend prompt)
```

- Paginated responses look like `{ items: T[], total, page, page_size, pages }`.
- Errors look like `{ detail: string, code: string, fields?: Record<string,string> }`; show field errors inline in forms.
- Generate TypeScript types from the backend OpenAPI spec with `openapi-typescript` into `src/lib/api/schema.d.ts`, and use a small typed fetch wrapper (`openapi-fetch`).
- Server Components fetch with `next: { tags: ['packages', `package:${slug}`], revalidate: 3600 }`.
- `POST /api/revalidate` (Next route handler, secret-protected) is called by the backend to revalidate by tag.

---

## 10. SEO and content

- `generateMetadata` on every page: title template `%s | Hanumant Holidays`, description, canonical, Open Graph and Twitter cards. Generate OG images dynamically with `next/og` (package image, title and price).
- `sitemap.ts` (packages, destinations, blog posts) and `robots.ts`.
- JSON-LD: `TravelAgency` (with address, geo, phone, `aggregateRating`) site-wide, plus the page-specific schemas listed above.
- Clean slugs: `/tours/kashmir-paradise-6-days`.
- Breadcrumbs on every inner page.
- Semantic HTML, one H1 per page, descriptive alt text from the API.
- Hindi language support is phase 2 (structure i18n with `next-intl` now so it's easy to add later).

---

## 11. Accessibility

- WCAG 2.2 AA. Full keyboard navigation, visible focus rings (saffron 2px offset), skip-to-content link.
- Radix primitives for menus, dialogs, tabs and accordions.
- Carousels: pause button, arrow buttons with labels, no auto-advance faster than 5s.
- Form errors announced with `aria-live`.
- Minimum tap target 44×44px.

---

## 12. Folder structure

```
src/
  app/
    (site)/            layout.tsx, page.tsx, tours/, destinations/, ...
    (admin)/admin/     layout.tsx, dashboard/, packages/, enquiries/, ...
    api/revalidate/route.ts
    api/auth/[...]/route.ts
    sitemap.ts, robots.ts, opengraph-image.tsx
  components/
    ui/                shadcn components
    layout/            Header, MegaMenu, MobileNav, Footer, FloatingActions
    home/              Hero, SearchCard, StatsStrip, BentoDestinations, JourneyMap, ...
    package/           PackageCard, Gallery, ItineraryTimeline, BookingSidebar, ...
    forms/             EnquiryForm, CustomTourWizard, BookingSteps
    motion/            Reveal, Stagger, CountUp, Magnetic, Marquee, ParallaxImage
  lib/
    api/               client.ts, schema.d.ts, queries.ts
    validators/        zod schemas
    utils/             formatINR, formatDuration, whatsappLink, cn
    seo/               jsonld builders
  hooks/
  styles/globals.css
public/brand, public/images
```

---

## 13. Utilities to build

- `formatINR(19999)` → "₹19,999" (Indian grouping: ₹1,10,000)
- `whatsappLink(number, message)` with URL encoding and the current page URL
- `formatDuration(days, nights)` → "6D / 5N"
- `<Reveal>`, `<Stagger>`, `<CountUp>`, `<Magnetic>` motion primitives, all aware of reduced motion
- `useScrollDirection`, `useMediaQuery`, `useWishlist` (localStorage + sync)

---

## 14. Environment variables

```
NEXT_PUBLIC_SITE_URL=
NEXT_PUBLIC_API_URL=
API_URL=
REVALIDATE_SECRET=
NEXT_PUBLIC_RAZORPAY_KEY_ID=
NEXT_PUBLIC_TURNSTILE_SITE_KEY=
NEXT_PUBLIC_GA_ID=
NEXT_PUBLIC_WHATSAPP_NUMBER=
```

---

## 15. Testing and quality gates

- Vitest unit tests for utils, validators and the price calculator.
- Playwright end-to-end tests: home → search → filter → package → enquiry success; booking flow with Razorpay test mode; admin login → create package → appears on site after revalidation.
- Lighthouse CI on `/`, `/tours`, `/tours/[slug]` with budgets from section 5.
- axe accessibility checks in Playwright.
- Zero TypeScript errors and zero ESLint errors.

---

## 16. Build order

1. Project setup, design tokens, fonts, layout (Header/Footer), motion primitives
2. API client + generated types + mock data fallback (MSW) so the UI can be built before the backend is ready
3. Home page (all sections)
4. Tours listing + filters
5. Package detail
6. Enquiry + custom tour builder
7. Destinations, group tours, yatra, honeymoon, offers
8. Blog, about, contact, reviews, gallery
9. Booking + Razorpay
10. Admin panel
11. SEO, sitemap, JSON-LD, OG images
12. Performance pass, accessibility pass, tests, Lighthouse CI

After each step, run the app, check it on mobile (375px) and desktop (1440px), and fix issues before continuing.

---

## 17. Definition of done

- Every page in section 6 renders server-side with real API data and has loading, empty and error states.
- Lighthouse ≥ 95 on mobile for the key pages; Core Web Vitals inside the budget.
- Animations are smooth on a mid-range Android phone, and reduced motion is respected.
- An enquiry submitted on the site appears in the admin CRM with a reference ID, and the user sees that ID.
- Admin edits show up on the public site within seconds (on-demand revalidation).
- A `README.md` explains setup, env vars, scripts and deployment (Vercel).
