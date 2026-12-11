# Hanumant Holidays: Frontend

Next.js 16 (App Router, Cache Components) + Tailwind CSS v4 + Motion. Built from `../FRONTEND_PROMPT.md`.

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
| `/` | Home: hero slideshow, smart search, stats, trending carousel, India bento grid, themes, tour of the month, "how it works" scroll animation, international, group departures calendar, why us, yatra spotlight, testimonials marquee, FAQ, CTA |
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

All data access is in **`src/lib/api.ts`**. Each function matches an endpoint in `BACKEND_PROMPT.md` and currently reads mock data from `src/lib/data/`. To go live, replace each function body with a `fetch` to `${process.env.API_URL}/api/v1/...` and keep the `cacheTag()` calls.

- Enquiries: `src/lib/enquiry.ts` already POSTs to `NEXT_PUBLIC_API_URL/api/v1/enquiries` when that variable is set.
- Revalidation: set `REVALIDATE_SECRET` here and in the backend; the backend POSTs `{ secret, tags }` to `/api/revalidate`.

## Things to replace before launch

- Contact details, branches, stats, GSTIN: `src/lib/site.ts`
- Photos: currently Unsplash placeholders (`src/lib/data/images.ts`). The image loader (`src/lib/image-loader.ts`) also supports Cloudinary URLs.
- Testimonials and accreditations: `src/lib/data/content.ts`, `src/lib/site.ts` (sample content; replace with real reviews and memberships you actually hold)
- Policy text on the legal pages

## Not built yet (needs the backend)

Admin panel, online payment (Razorpay), customer login, blog.
