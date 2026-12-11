# Hanumant Holidays: Frontend

Next.js 16 (App Router, Cache Components) + Tailwind CSS v4 + Motion. The public website and the admin panel at `/admin`.

## Run it

```bash
cd frontend
npm install
cp .env.example .env.local     # optional; works without it
npm run dev                    # http://localhost:3000
```

Production build:

```bash
npm run build && npm start
```

## What's inside

| Route | What it is |
|---|---|
| `/` | Home: hero slideshow, smart search, stats, trending carousel, domestic destinations grid, themes, tour of the month, "how it works" scroll animation, international, group departures calendar, why us, yatra spotlight, testimonials marquee, FAQ, CTA |
| `/tours` | Listing with filters (region, destination, theme, duration, budget, month, tour type), sort, pagination; all in the URL |
| `/tours/[slug]` | Package detail: gallery + lightbox, sticky section tabs, day-wise itinerary, inclusions, hotels, dates & prices, policies, reviews, FAQ, live price calculator, similar tours, JSON-LD |
| `/destinations`, `/destinations/[slug]` | Destination index and landing pages |
| `/group-tours`, `/yatra`, `/honeymoon` | Themed landing pages |
| `/customised-tour` | 6-step "plan my trip" builder (progress saved in localStorage) |
| `/about`, `/contact`, `/wishlist` | Company story, branches + contact form, saved packages |
| `/privacy`, `/terms`, `/cancellation-policy` | Policy pages (placeholder text: have it reviewed) |
| `/api/revalidate` | Webhook for the backend to refresh cached pages after admin edits |

Global: transparent header with mega-menu, mobile menu, quick-enquiry drawer (with reference ID), floating WhatsApp, wishlist, smooth scroll, reduced-motion support.

## Connecting the FastAPI backend

The site reads everything from the FastAPI public API through **`src/lib/api.ts`**: packages, destinations, departures, themes, testimonials, FAQs and site settings (phone, WhatsApp, address, stats, socials). Each function is cached with `"use cache"` and a `cacheTag()` that matches the backend's revalidation tags.

| Variable | Used for |
| --- | --- |
| `API_URL` | Server-side origin of the API, e.g. `http://localhost:8000`. Leave unset to use the built-in sample data in `src/lib/sample-api.ts`. |
| `NEXT_PUBLIC_API_URL` | Origin the browser posts enquiries to (`/api/v1/enquiries`). Sent straight from the browser so the backend's per-visitor rate limit sees the real IP. Unset, enquiries use a local mock. |
| `REVALIDATE_SECRET` | Must equal the backend's `NEXT_REVALIDATE_SECRET`. After an admin edit the backend POSTs `{ secret, tags }` to `/api/revalidate`, and the affected pages refresh on the next visit. Without it, edits appear once the cache expires (about an hour). |

Site settings saved in the admin override the defaults in `src/lib/site.ts`; blank settings keep the default.

## Sample data and the seed catalogue

`src/lib/data/` holds the starting catalogue: 14 destinations (Domestic: Kerala, Goa, Char Dham, Leh – Ladakh, Kashmir, Himachal, Nepal, Tirupati; International: Dubai, Bali, Thailand, Singapore, Vietnam, Bhutan), 16 tours, themes, testimonials and FAQs. The site uses it when `API_URL` is empty, and the backend seeds its database from the same data. After editing it, run `npm run export:catalog` to update `backend/seed/catalog.json`, then `make reset` in `backend/`.

The Domestic region is stored as `india` in URLs and the API (`/tours?region=india`); only the labels say Domestic.

## Things to replace before launch

- Contact details, branches, stats, GSTIN: `src/lib/site.ts`
- Photos: currently Unsplash placeholders (`src/lib/data/images.ts`); Nepal and Tirupati reuse other photos until real ones are uploaded in the admin. The image loader (`src/lib/image-loader.ts`) also supports Cloudinary URLs.
- Testimonials and accreditations: `src/lib/data/content.ts`, `src/lib/site.ts` (sample content; replace with real reviews and memberships you actually hold)
- Policy text on the legal pages

## Admin panel (`/admin`)

Sign in at `http://localhost:3000/admin` with the admin account created by the backend's `make seed` (`ADMIN_EMAIL` / `ADMIN_PASSWORD` in `backend/.env`). Set `API_URL` (server-only) to the FastAPI origin, e.g. `http://localhost:8000`.

| Section | What you can do |
| --- | --- |
| Dashboard | Enquiries, conversion, revenue, follow-ups due, top packages, departures filling up |
| Enquiries | Filter, search, assign, set follow-ups, log notes, mark won/lost, export CSV, call or WhatsApp in one click |
| Bookings | Payments, travellers (IDs masked), confirm/complete/cancel, Razorpay refunds, internal notes |
| Booking slips | Office and phone bookings: **+ New booking** records the customer, tour, adults/children with the price per person, up to four payments received and notes, plus the booking-form details: a second mobile, train and hotel room (AC / Non-AC), persons per room and the passenger list (name, gender, age). Slip numbers start at 800. Each slip has two branded PDFs, the booking slip (bill) and the booking form (a signature line per passenger and the cancellation policy from Settings), each to download or print, and both sent as links on WhatsApp to the customer's number |
| Packages | Full editor (photos, itinerary, hotels, FAQs, SEO), publish, duplicate, departure dates with seats and prices, passenger lists |
| Destinations, themes, policies, testimonials, FAQs, blog, banners, coupons | List + edit drawer |
| Site settings, team, activity log | Admins only |

How sign-in works: the browser never sees a token. `src/app/api/admin/*` route handlers keep FastAPI's access and refresh tokens in httpOnly cookies on this site's domain and forward each call (`src/lib/admin/bff.ts`). Mutations need a same-origin request with an `x-hh-admin` header (CSRF), and `src/proxy.ts` sends signed-out visitors to the login page. This works even when the site and the API are on different domains (e.g. Vercel + Render).

Code: pages in `src/app/admin/`, components in `src/components/admin/`, API client and types in `src/lib/admin/`.

## Not built yet

- Online payment checkout on the site, customer login, public blog pages.
