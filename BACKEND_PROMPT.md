# Hanumant Holidays: Backend Build Prompt (FastAPI)

> Copy this whole file into your AI coding assistant as the task brief.
> The frontend is a separate Next.js app described in `FRONTEND_PROMPT.md`. The endpoints in section 6 are the shared contract.

---

## 1. Role and goal

You are a senior Python backend engineer. Build the complete, production-ready REST API for **Hanumant Holidays**, an Indian travel agency selling domestic and international packages, fixed-departure group tours, yatras (pilgrimages), honeymoon trips and customised tours.

The API serves:
1. The **public website** (fast, cacheable reads; enquiries; bookings and payments)
2. The **admin panel** (content management, enquiry CRM, bookings, reports)

**Non-functional targets:**
- p95 response time **< 100ms** for cached public reads and **< 300ms** for uncached reads/writes
- Handles 200 requests/second on a single small instance (2 vCPU / 4 GB)
- Secure by default (OWASP API Top 10), fully typed, 85%+ test coverage on services

---

## 2. Tech stack (use exactly this)

- **Python 3.12**, **FastAPI** (latest), **Uvicorn** (Gunicorn with Uvicorn workers in production)
- **Pydantic v2** + `pydantic-settings` for config
- **PostgreSQL 16** with **SQLAlchemy 2.0 (async)** + `asyncpg`
- **Alembic** for migrations
- **Redis 7** for caching, rate limiting, OTP codes and the task queue broker
- **ARQ** (async Redis queue) for background jobs: emails, WhatsApp messages, PDF generation, image processing
- **Auth:** JWT (access 15 min + refresh 7 days, rotating) with `pyjwt`; passwords hashed with `argon2-cffi`
- **Payments:** Razorpay (`razorpay` SDK), with webhook signature verification
- **Media:** Cloudinary *or* S3-compatible storage (Cloudflare R2), behind a `StorageService` interface; generate AVIF/WebP variants and a tiny base64 blur placeholder on upload
- **Email:** Resend or SMTP, behind an `EmailService` interface, using Jinja2 HTML templates
- **WhatsApp:** WhatsApp Cloud API (Meta) behind a `WhatsAppService` interface (with a no-op driver for development)
- **PDF:** WeasyPrint for itinerary and booking voucher PDFs
- **Search:** PostgreSQL full-text search (`tsvector` + GIN index) and `pg_trgm` for typeahead
- **Rate limiting:** `slowapi` backed by Redis
- **Bot protection:** Cloudflare Turnstile verification on public forms
- **Observability:** `structlog` JSON logs, request ID middleware, Sentry, Prometheus metrics (`prometheus-fastapi-instrumentator`), `/health` and `/ready` endpoints
- **Tooling:** `uv` for dependencies, `ruff` (lint + format), `mypy --strict`, `pytest` + `pytest-asyncio` + `httpx.AsyncClient`, `factory-boy`, `testcontainers` for Postgres/Redis
- **Docker** + `docker-compose.yml` (api, worker, postgres, redis, mailpit)

---

## 3. Project structure

```
backend/
  app/
    main.py                  # app factory, middleware, routers, lifespan
    core/
      config.py              # Settings (pydantic-settings)
      security.py            # JWT, password hashing, permissions
      database.py            # async engine, session dependency
      cache.py               # Redis client, @cached decorator, tag invalidation
      rate_limit.py
      logging.py
      exceptions.py          # AppError hierarchy + handlers → {detail, code, fields}
    models/                  # SQLAlchemy ORM models
    schemas/                 # Pydantic request/response models
    repositories/            # DB access (no business logic)
    services/                # business logic (pricing, booking, enquiry, revalidation, ...)
    api/
      deps.py                # get_db, get_current_user, require_role, pagination
      v1/
        public/              # packages, destinations, search, enquiries, bookings, ...
        admin/               # CRUD + CRM + reports
        auth.py
        webhooks.py          # razorpay, whatsapp
    integrations/            # razorpay, storage, email, whatsapp, turnstile, nextjs_revalidate
    workers/                 # ARQ tasks + settings
    templates/               # email + PDF Jinja templates
    utils/                   # slugify, reference ids, money, dates (IST)
  migrations/                # Alembic
  scripts/seed.py            # realistic seed data
  tests/
  pyproject.toml
  Dockerfile
  docker-compose.yml
  .env.example
  README.md
```

Layering rule: **router → service → repository → model**. Routers contain no SQL. Services contain no HTTP concerns.

---

## 4. Data model

All tables get `id` (UUID v7 primary key), `created_at`, `updated_at` (timestamptz, UTC). Content tables also get `is_published`, `sort_order` and SEO fields (`seo_title`, `seo_description`, `og_image_url`). Soft delete (`deleted_at`) on packages, destinations and blog posts.

### Content
- **Region**: name, slug, `type` (`india` | `international`)
- **Destination**: name, slug, region_id, country, state, tagline, description (rich text), hero_image, gallery[], best_time_to_visit, ideal_duration, nearest_airport, lat/lng, highlights[] (JSONB), things_to_do (JSONB), is_featured, package_count (denormalised)
- **Theme**: name, slug, icon (honeymoon, family, pilgrimage, adventure, beach, hill, wildlife, senior, women-only, corporate, school)
- **Package**:
  - Fields: title, slug, code (e.g. `HH-KSH-06`), summary, description, `tour_type` (`group` | `private` | `customisable`), `category` (`domestic` | `international`), duration_days, duration_nights, route (text[]: "Srinagar", "Gulmarg"…), start_city, end_city, highlights[]
  - Inclusion flags: includes_flights, includes_hotel, includes_meals, includes_transfers, includes_sightseeing
  - Meal and pricing: meal_plan (`veg` | `jain` | `veg_jain` | `mixed`), base_price, original_price (for strike-through), price_unit (`per_person_twin` | `per_couple`), emi_from
  - Other: rating_avg, rating_count, is_featured, is_bestseller, is_featured_of_month, cover_image, cancellation_policy_id, `search_vector` (tsvector, generated)
  - Many-to-many with destinations and themes
- **PackageImage**: package_id, url, alt, width, height, blur_data_url, sort_order
- **ItineraryDay**: package_id, day_number, title, description, meals (`B`,`L`,`D` flags), overnight_city, hotel_name, activities[], optional_activities[]
- **PackageInclusion**: package_id, `kind` (`inclusion` | `exclusion`), text, sort_order
- **PackageHotel**: package_id, city, hotel_name, star_category, nights, note ("or similar")
- **PackageFAQ**: package_id, question, answer
- **Departure**: package_id, start_date, end_date, total_seats, booked_seats, price_twin, price_triple, price_single, price_child_with_bed, price_child_no_bed, price_infant, status (`open` | `filling_fast` | `sold_out` | `closed`), tags[] (`women_special`, `senior_special`, `honeymoon_group`)
- **CancellationPolicy**: name, slabs (JSONB: `[{days_before: 30, refund_percent: 75}, ...]`), terms
- **Testimonial**: customer_name, city, package_id?, rating (1–5), title, body, photo_url, travel_month, is_featured, source (`site` | `google`)
- **FAQ**: scope (`home` | `general` | `yatra` …), question, answer, sort_order
- **BlogPost**: title, slug, excerpt, content (HTML/MDX), cover_image, category, tags[], author_id, reading_minutes, published_at, related_package_ids[]
- **Banner / Offer**: title, subtitle, image, cta_text, cta_url, starts_at, ends_at, placement (`home_hero` | `offers_page`)
- **Coupon**: code, discount_type (`flat` | `percent`), value, max_discount, min_amount, valid_from, valid_to, usage_limit, used_count, applicable_package_ids[]
- **SiteSettings** (single row, JSONB): phones, whatsapp_number, emails, address, branches[], socials, stats (travellers, years, destinations, tours_run), google_rating, gst_number, accreditations[]

### Leads and sales
- **Enquiry**:
  - Fields: `reference_id` (unique, `HH-ENQ-2026-000123`), type (`quick` | `package` | `custom` | `contact` | `group`), name, phone (E.164), email, city, package_id?, destinations[], travel_month / travel_date_from / travel_date_to, adults, children, child_ages[], infants, budget_per_person, hotel_category, meal_preference, interests[], occasion, message, preferred_contact_time
  - Tracking: source_page, utm_source/medium/campaign, ip_hash, user_agent
  - CRM: status (`new` | `contacted` | `quoted` | `won` | `lost` | `spam`), assigned_to_id, follow_up_at, lost_reason
- **EnquiryNote**: enquiry_id, author_id, body, created_at
- **Booking**: `booking_ref` (`HH-BK-2026-000045`), package_id, departure_id, contact name/phone/email, room_sharing, travellers_count, price breakup (JSONB: base, child, single supplement, discount, GST, TCS, total), amount_total, amount_paid, payment_mode (`deposit` | `full`), status (`pending_payment` | `confirmed` | `partially_paid` | `cancelled` | `refunded` | `completed`), coupon_id?, notes
- **Traveller**: booking_id, full_name, gender, dob/age, id_type, id_number (encrypted at rest), meal_preference
- **Payment**: booking_id, provider (`razorpay`), order_id, payment_id, signature, amount, currency (INR), status, raw_payload (JSONB), paid_at
- **NewsletterSubscriber**: email, is_confirmed, unsubscribed_at

### Users and audit
- **User** (staff/admin): name, email, password_hash, role (`admin` | `staff`), is_active, last_login_at
- **RefreshToken**: user_id, token_hash, expires_at, revoked_at, replaced_by
- **AuditLog**: user_id, action, entity, entity_id, diff (JSONB), ip, created_at

Indexes: slugs (unique), `packages(is_published, category, base_price)`, `departures(package_id, start_date)`, GIN on `search_vector`, trigram on `destinations.name` and `packages.title`, `enquiries(status, created_at)`, `enquiries(phone)`.

---

## 5. Business rules

1. **Reference IDs** are human-readable and sequential per year (`HH-ENQ-{YYYY}-{6-digit}`), generated with a Postgres sequence per type.
2. **Pricing service** (`services/pricing.py`) is the single source of truth:
   - Total = Σ(travellers × price for their sharing type) + child/infant prices − coupon discount
   - GST at 5% on the package (configurable)
   - TCS on international packages, following current Indian rules (configurable rate and threshold)
   - Deposit = max(configurable % of total, a fixed minimum per person)
   - Return a full breakup; the frontend never calculates final prices itself
3. **Seat inventory:** booking a departure uses `SELECT … FOR UPDATE` on the departure row. Seats are held for 15 minutes while payment is `pending_payment`; an ARQ cron job releases expired holds. The status changes to `filling_fast` automatically at ≤ 20% seats left and to `sold_out` at 0.
4. **Payments:** create a Razorpay order server-side. Verify the signature on `/verify-payment` **and** handle the `payment.captured` webhook idempotently (unique on `payment_id`). Never trust amounts sent by the client.
5. **Enquiry side effects** (in background jobs, so the API responds in < 200ms):
   - Email the customer a confirmation with the reference ID
   - Send a WhatsApp template message to the customer (if enabled)
   - Notify the sales team (email + WhatsApp group/number)
   - De-duplicate: the same phone + package within 10 minutes returns the existing reference ID instead of creating a new enquiry
6. **Booking side effects:** confirmation email with a PDF voucher and itinerary attached, WhatsApp confirmation, admin notification.
7. **Content changes** (admin create/update/delete/publish) must:
   - Invalidate the related Redis cache tags
   - Call the Next.js `POST {FRONTEND_URL}/api/revalidate` with `{ secret, tags: ["packages", "package:{slug}", ...] }` as a background job, with retry
8. `package_count` on Destination and `rating_avg`/`rating_count` on Package are recalculated when relevant data changes.
9. All dates are stored in UTC; departure dates are a plain `date`; the API returns times in ISO 8601, and the business timezone is `Asia/Kolkata`.
10. Money is stored as integer paise or `Numeric(12,2)` and never as float. Responses include both the raw number and nothing pre-formatted (the frontend formats ₹).

---

## 6. API endpoints (`/api/v1`)

### Public (no auth, cached, rate-limited)
| Method | Path | Notes |
|---|---|---|
| GET | `/packages` | Filters: `destination`, `region` (india/international), `theme`, `tour_type`, `min_days`, `max_days`, `min_price`, `max_price`, `month` (YYYY-MM, has an open departure), `meal_plan`, `q`. Sort: `popular`, `price_asc`, `price_desc`, `duration`, `newest`. Paginated. Returns card fields plus `next_departure`. |
| GET | `/packages/featured` | `{ trending: [], featured_of_month, bestsellers: [] }` |
| GET | `/packages/{slug}` | Full detail: images, itinerary, inclusions, hotels, faqs, policy, destinations, themes, rating summary, SEO |
| GET | `/packages/{slug}/departures` | Upcoming departures with seats_left and prices |
| GET | `/packages/{slug}/similar` | 6 similar packages (same destination/theme, closest price) |
| GET | `/packages/{slug}/itinerary.pdf` | Generated PDF (cached) |
| GET | `/destinations` | `?region=&featured=` |
| GET | `/destinations/{slug}` | Detail and top packages |
| GET | `/themes` | |
| GET | `/group-departures` | `?month=YYYY-MM&region=&tag=`, grouped by package |
| GET | `/search/suggest` | `?q=`: trigram typeahead returning `[{type: destination|package, title, slug, image, subtitle}]` with ≤ 8 results and < 50ms response |
| GET | `/testimonials` | `?package=&rating=&featured=&page=` |
| GET | `/faqs` | `?scope=` |
| GET | `/blog`, `/blog/{slug}` | `?category=&tag=&page=` |
| GET | `/offers/active` | Banners and offers that are currently live |
| GET | `/settings/public` | Contact details, stats, socials, accreditations |
| GET | `/sitemap-data` | Slugs and `updated_at` for packages, destinations and blog posts (used by Next.js `sitemap.ts`) |
| POST | `/enquiries` | Turnstile token required. Returns `201 { reference_id, status }`. Limit: 5/min/IP. |
| GET | `/enquiries/{reference_id}/status` | Requires `phone_last4`; returns status only |
| POST | `/newsletter` | Double opt-in email |
| POST | `/coupons/validate` | `{ code, package_id, departure_id, travellers }` → discount and new breakup |
| POST | `/pricing/quote` | `{ departure_id, room_sharing, adults, children[], infants, coupon? }` → full price breakup |
| POST | `/bookings` | Creates the booking, holds seats, creates a Razorpay order → `{ booking_id, booking_ref, razorpay_order_id, amount, currency, key_id }` |
| POST | `/bookings/{id}/verify-payment` | `{ razorpay_payment_id, razorpay_order_id, razorpay_signature }` |
| GET | `/bookings/{booking_ref}` | Requires an email or phone match; returns summary and voucher link |

### Auth
`POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/change-password`. Lock out for 15 minutes after 5 failed logins.

### Admin (`/admin/*`, JWT required, role-checked, every write is audit-logged)
- `GET /admin/dashboard`: KPIs (enquiries today/7d/30d, conversion rate, bookings, revenue, top packages, enquiries by source), each with a date range
- Full CRUD for `packages` (with nested itinerary days, inclusions, hotels, faqs, departures, images), `destinations`, `themes`, `regions`, `testimonials`, `faqs`, `blog`, `banners`, `coupons`, `cancellation-policies`, `users` (admin only)
- `POST /admin/packages/{id}/duplicate`, `PATCH /admin/packages/{id}/publish`
- `PATCH /admin/packages/{id}/images/reorder`, `PATCH /admin/packages/{id}/itinerary/reorder`
- `POST /admin/uploads`: multipart image upload → `{ url, width, height, blur_data_url }`. Max 10 MB; jpg/png/webp only; content is validated, not just the extension.
- `GET /admin/enquiries`: filters (status, type, assigned_to, date range, package, search by name/phone/ref), paginated, sortable
- `PATCH /admin/enquiries/{id}`: status, assignee, follow_up_at; `POST /admin/enquiries/{id}/notes`
- `GET /admin/enquiries/export.csv`
- `GET /admin/bookings`, `GET /admin/bookings/{id}`, `PATCH /admin/bookings/{id}` (status, notes), `POST /admin/bookings/{id}/refund`
- `GET /admin/departures/{id}/manifest.csv`
- `GET/PUT /admin/settings`
- `GET /admin/audit-logs`

### Webhooks
- `POST /webhooks/razorpay`: verifies the signature, idempotent
- `GET/POST /webhooks/whatsapp`: verification challenge and delivery status

### Conventions
- Paginated responses: `{ items, total, page, page_size, pages }` (`page_size` default 12, max 50).
- Errors: `{ detail: str, code: str, fields?: {field: message} }`, with codes like `VALIDATION_ERROR`, `NOT_FOUND`, `SEATS_UNAVAILABLE`, `PAYMENT_VERIFICATION_FAILED`, `RATE_LIMITED`.
- JSON fields use `snake_case`. The frontend generates its types from `/openapi.json`, so every route needs `response_model`, `summary`, `tags` and examples.
- Public GET responses send `Cache-Control: public, max-age=60, stale-while-revalidate=300` and an `ETag`.

---

## 7. Performance

- **Redis cache** for all public GETs through an `@cached(ttl, tags=[...])` decorator. The key includes normalised query params. Tag-based invalidation is used on admin writes.
- Use `selectinload` / `joinedload` deliberately and never allow N+1 queries (add a test that counts queries for `/packages` and `/packages/{slug}`).
- Card list endpoints select only the card columns (a separate lightweight schema), not full detail.
- GZip/Brotli middleware for responses over 1 KB.
- `orjson` response class.
- DB pool sized for workers (`pool_size=10, max_overflow=20`), with `statement_timeout=5s`.
- Heavy work (emails, PDFs, image variants, revalidation calls) always runs in ARQ workers, never inside the request.
- Precompute `search_vector` with a generated column and a GIN index.
- Load test with **Locust** (script in `tests/load/`) and record the results in the README.

---

## 8. Security

- CORS allows only `FRONTEND_URL` and the admin domain, with credentials allowed.
- Security headers middleware (HSTS, X-Content-Type-Options, Referrer-Policy, frame-ancestors none).
- Argon2 password hashing, JWT signed with HS256 using a 64-byte secret (or RS256), short-lived access tokens, rotating refresh tokens stored hashed, refresh token reuse detection.
- Role-based access with a `require_role("admin")` dependency.
- Rate limits: enquiries 5/min/IP, login 10/min/IP, suggest 60/min/IP, everything else 120/min/IP.
- Turnstile verification on enquiry, newsletter and booking creation; a honeypot field is rejected silently.
- Input validation with strict Pydantic types: Indian phone numbers through `phonenumbers`, email through `email-validator`, and HTML content sanitised with `nh3` (blog/description fields).
- Traveller ID numbers encrypted at rest (Fernet, key from env).
- IP addresses stored only as salted hashes (privacy, following the DPDP Act 2023).
- Secrets only come from env; `.env.example` is committed and `.env` is never committed.
- Uploads: validate MIME with `python-magic`, re-encode images with Pillow (removes EXIF and payloads), random file names.
- Razorpay signatures verified with `hmac.compare_digest`.
- `pip-audit` and `bandit` run in CI.

---

## 9. Seed data (`scripts/seed.py`)

Create realistic seed data so the frontend looks complete right away:
- Regions: North India, West India, South India, East & North-East, International (Asia), International (Middle East), International (Europe)
- 20 destinations: Kashmir, Himachal, Uttarakhand, Leh-Ladakh, Rajasthan, Gujarat, Kerala, Goa, Andaman, Sikkim, Meghalaya, Varanasi, Char Dham, Vaishno Devi, Dubai, Thailand, Bali, Singapore, Vietnam, Bhutan
- 30 packages across all themes, each with a complete day-wise itinerary, inclusions/exclusions, hotels, 3–6 upcoming departures over the next 6 months, and realistic INR prices (e.g. Kashmir 6D/5N ₹19,999 per person twin sharing, struck-through original price ₹24,999)
- 12 themes, 25 testimonials, 10 home FAQs, 6 blog posts, 2 banners, 2 coupons (`WELCOME5`, `EARLYBIRD10`)
- Admin user from env (`ADMIN_EMAIL`, `ADMIN_PASSWORD`) and a staff user
- Use royalty-free placeholder image URLs (Unsplash) with alt text

---

## 10. Environment variables (`.env.example`)

```
ENV=development
APP_NAME=Hanumant Holidays API
API_V1_PREFIX=/api/v1
DATABASE_URL=postgresql+asyncpg://hh:hh@localhost:5432/hanumant
REDIS_URL=redis://localhost:6379/0
JWT_SECRET=
JWT_ACCESS_MINUTES=15
JWT_REFRESH_DAYS=7
FERNET_KEY=
IP_HASH_SALT=
FRONTEND_URL=http://localhost:3000
ADMIN_URL=http://localhost:3000/admin
NEXT_REVALIDATE_URL=http://localhost:3000/api/revalidate
NEXT_REVALIDATE_SECRET=
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
TURNSTILE_SECRET=
STORAGE_DRIVER=cloudinary        # or s3
CLOUDINARY_URL=
S3_ENDPOINT=
S3_BUCKET=
S3_ACCESS_KEY=
S3_SECRET_KEY=
EMAIL_DRIVER=smtp                # or resend
SMTP_HOST=localhost
SMTP_PORT=1025
RESEND_API_KEY=
EMAIL_FROM="Hanumant Holidays <hello@hanumantholidays.com>"
SALES_NOTIFY_EMAIL=
WHATSAPP_DRIVER=noop             # or cloud_api
WHATSAPP_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
SALES_WHATSAPP_NUMBER=
GST_PERCENT=5
TCS_PERCENT=5
DEPOSIT_PERCENT=25
DEPOSIT_MIN_PER_PERSON=5000
SENTRY_DSN=
ADMIN_EMAIL=
ADMIN_PASSWORD=
```

---

## 11. Testing

- `pytest` with a real Postgres and Redis (testcontainers); each test runs in a transaction that is rolled back.
- Unit tests: pricing service (all sharing types, children, coupons, GST/TCS, deposit), reference ID generator, cancellation refund calculator, slug generator.
- API tests for every public and admin endpoint: happy path, validation errors, auth/role failures, 404s.
- Concurrency test: 10 simultaneous bookings for the last 3 seats must result in exactly 3 confirmed holds.
- Payment tests: valid/invalid signature, duplicate webhook (idempotency), amount tampering.
- Query-count tests on list/detail endpoints.
- Coverage ≥ 85% for `services/` and `api/`.

---

## 12. DevOps

- Multi-stage `Dockerfile` (uv, slim image, non-root user).
- `docker-compose.yml`: `api`, `worker`, `postgres`, `redis`, `mailpit` (local email UI).
- `Makefile`: `dev`, `test`, `lint`, `migrate`, `seed`, `openapi` (exports `openapi.json` for the frontend type generation).
- GitHub Actions: ruff, mypy, pytest, pip-audit, bandit, build image.
- Deploy target: Railway / Render / Fly.io or a VPS with Docker; managed Postgres (Neon/Supabase) and Upstash/managed Redis are fine. Run Alembic migrations on release.
- Daily automated Postgres backups.

---

## 13. Build order

1. Project skeleton, config, DB, Redis, logging, error handling, health checks, Docker Compose
2. Models + Alembic migration + seed script
3. Public read endpoints (packages, destinations, themes, search suggest, testimonials, faqs, blog, settings) + caching
4. Enquiries + Turnstile + rate limiting + background notifications
5. Auth (login/refresh/logout/me) + roles
6. Admin CRUD for all content + uploads + cache invalidation + Next.js revalidation
7. Enquiry CRM endpoints + CSV export
8. Pricing service + coupons + bookings + seat holds + Razorpay + webhooks + PDF vouchers
9. Dashboard/report endpoints + audit log
10. Tests, load test, security pass, README

Run the tests and check `/docs` after each step before moving on.

---

## 14. Definition of done

- `docker compose up` + `make migrate seed` gives a working API with realistic data at `http://localhost:8000/docs`.
- Every endpoint in section 6 is implemented, typed and documented in OpenAPI, with examples.
- The frontend can generate types from `/openapi.json` and use every endpoint without workarounds.
- Cached public reads have p95 < 100ms in the Locust test.
- Enquiry → email + WhatsApp + admin CRM entry works end to end; booking → Razorpay test payment → confirmed booking + PDF voucher works end to end.
- All tests pass; ruff and mypy are clean; no secrets in the repo.
- `README.md` documents setup, env vars, architecture, commands and deployment.
