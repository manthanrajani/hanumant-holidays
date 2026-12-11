# Hanumant Holidays API

FastAPI backend for the Hanumant Holidays website and its admin panel. It serves:

- the public catalogue,
- enquiries, quotes and bookings with Razorpay payments,
- the CRM and content admin API.

Interactive docs are at `/docs`. There are 78 endpoints.

| Layer | Choice |
| --- | --- |
| API | FastAPI, Pydantic v2, Python 3.12, managed with [uv](https://docs.astral.sh/uv/) |
| Database | PostgreSQL 16 with SQLAlchemy 2 (async, asyncpg) and Alembic; full-text and trigram search |
| Cache | In-memory LRU, or Redis when `REDIS_URL` is set. ETag/304 and tag-based invalidation |
| Payments | Razorpay orders, signature verification and idempotent webhooks. A signed mock driver is used in development |
| Media | Pillow validation and WebP re-encode, stored locally or on Cloudinary |
| Email / WhatsApp | Console, SMTP or Resend email; WhatsApp Cloud API templates |
| Auth | Argon2 passwords, 15-minute JWTs, rotating refresh tokens with reuse detection, lockout |
| Ops | structlog request logs, Prometheus `/metrics`, Sentry, `/health` and `/ready`, rate limits, security headers |

## Run it locally

You need Python 3.12, uv and PostgreSQL 16. Docker is the alternative, described below.

```bash
cd backend
cp .env.example .env
make secrets                     # paste the output into .env; also set ADMIN_PASSWORD
createdb hanumant
make install migrate seed        # schema, then the same 16 tours the site shows, plus the admin user
make dev                         # http://localhost:8000/docs
```

Without uv, install the pinned requirements with pip (generated from `uv.lock` by `make requirements`):

```bash
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt   # requirements.txt alone for production
alembic upgrade head && python -m scripts.seed
uvicorn app.main:app --reload --port 8000
```

To run everything in Docker:

```bash
make up
```

This starts the API, Postgres, Redis and Mailpit, then seeds the database. Emails sent locally appear at http://localhost:8025.

To point the site at the API, set `API_URL=http://localhost:8000` and `NEXT_PUBLIC_API_URL=http://localhost:8000` in `frontend/.env.local`. For instant refreshes after admin edits, set the same random string as `REVALIDATE_SECRET` there and `NEXT_REVALIDATE_SECRET` here.

## Commands

| Command | What it does |
| --- | --- |
| `make test` | Run all 128 tests against a real Postgres database (`hanumant_test`; override with `TEST_DATABASE_URL`) |
| `make cov` | Run the tests with coverage (currently 91%; CI requires 85%) |
| `make lint` / `make fmt` | Check or fix lint and formatting with ruff |
| `make typecheck` | Run mypy in strict mode |
| `make check` | Run lint, type check and tests together |
| `make migration m="add x"` | Autogenerate an Alembic migration |
| `make reset` | Wipe and re-seed the database (refused when `ENV=production`) |
| `make requirements` | Regenerate `requirements.txt` and `requirements-dev.txt` from `uv.lock` |
| `make openapi` | Write `openapi.json` |
| `make load` | Start a Locust load test at http://localhost:8089 |

The CI workflow is [`.github/workflows/backend.yml`](../.github/workflows/backend.yml). It runs these checks in order:

1. ruff and mypy
2. pytest with a Postgres service
3. bandit and pip-audit
4. a Docker build

## Layout

```
app/
  api/v1/          routers: public/, auth, webhooks, admin/ (generic CRUD factory + packages, sales, system)
  services/        business logic: pricing, bookings, inventory, enquiries, auth, pdf, dashboard…
  repositories/    catalogue queries (search, filters, N+1-free loading)
  models/          SQLAlchemy models (28 tables)
  schemas/         request/response models; public.py mirrors the frontend's TypeScript types
  integrations/    razorpay, email, whatsapp, storage, turnstile, next.js revalidation
  core/            config, database, security, cache, rate limits, logging, middleware
migrations/        Alembic
scripts/seed.py    seeds from seed/catalog.json (exported from the frontend's mock data)
tests/             unit/, api/, load/
```

## How the key flows work

### Booking

1. `POST /bookings` locks the departure row and holds seats for 15 minutes.
2. It then creates a Razorpay order for the deposit or the full amount.
3. Payment is confirmed by either the browser (`verify-payment`) or the webhook. Both paths are idempotent, so whichever arrives first wins.
4. A scheduler releases expired holds every minute.
5. A payment that arrives after its hold has expired re-reserves the seats if they are still free. If they are not, the booking is flagged `needs_attention`.

### Pricing

- GST is 5%.
- International trips add TCS: 5%, or 20% above ₹10 lakh.
- The deposit is the larger of 25% of the total and ₹5,000 per person.
- Full payment is required when departure is within 21 days.
- All rates live in settings.

### Caching

- Public GET responses are cached and carry an ETag.
- Every admin write invalidates the matching cache tags, such as `packages` or `package:{slug}`.
- The same writes call the Next.js `/api/revalidate` endpoint so the site updates immediately.

### Security

- Traveller ID numbers are encrypted at rest with Fernet and masked in the admin.
- Enquiry IPs are stored as salted hashes.
- CSV exports are protected against formula injection.
- Every admin change is written to the audit log with a diff.

## Admin API

All routes are under `/api/v1/admin`. Roles: `admin` has full access; `staff` can use the CRM and edit content, but cannot manage settings, users or the audit log, or delete anything.

- **Dashboard and system:** `dashboard`, `settings`, `uploads`, `users`, `audit-logs`
- **Catalogue:**
  - `packages`: nested save, publish, duplicate, reorder
  - `departures`: includes a manifest CSV
  - also `destinations`, `themes`, `cancellation-policies`
- **Content:** `testimonials`, `faqs`, `blog`, `banners`, `coupons`
- **Sales:**
  - `enquiries`: filters, notes, assign, CSV export
  - `bookings`: status transitions, refunds
  - `booking-slips`: office/phone bookings numbered from 800 (a Postgres sequence), up to four instalments, and two branded PDFs: the bill (`/{id}/bill.pdf`) and the booking form (`/{id}/booking-form.pdf`), with the passenger list, a signature column and the cancellation policy that admins edit in site settings (`cancellation_policy`). Each slip also has unguessable public links, `/api/v1/bills/{token}.pdf` and `/api/v1/booking-forms/{token}.pdf`, used in the WhatsApp message to the customer

The admin panel UI is `/admin` in the Next.js app (see `frontend/README.md`).

## Deploying

1. Build the image from `backend/` with the Dockerfile. Any container host works: Render, Railway, Fly, or a VM.
2. Use a managed Postgres database with the `pg_trgm` extension available.
3. The container runs `alembic upgrade head` on start.
4. Set `ENV=production`. Startup fails unless these are set:
   - a strong `JWT_SECRET`
   - `FERNET_KEY`
   - `IP_HASH_SALT`
   - `PAYMENTS_DRIVER=razorpay` with live keys
5. Set `TRUST_PROXY_HEADERS=true` behind the host's proxy.
6. Point the Razorpay webhook (`payment.captured`, `order.paid`, `payment.failed`) at `/api/v1/webhooks/razorpay`.
7. With more than one instance, set `REDIS_URL` and `RUN_SCHEDULER=true` on exactly one instance.

## Differences from the original spec

- **Region:** an enum (`north`, `south`, …), not a separate table. The site has a fixed list.
- **Background jobs:** run in-process (an asyncio runner with retries, plus a scheduler), not ARQ. If volume grows, the same job functions can move to a worker.
- **PDFs:** fpdf2 instead of WeasyPrint, because WeasyPrint needs system libraries that make the image larger.
- **Seed data:** the 16 seed tours, 14 destinations and 6 testimonials come from the frontend's sample data (`seed/catalog.json`, written by `npm run export:catalog` in `frontend/`). The testimonials, contact details and `SITE_SETTINGS` in `scripts/seed.py` are placeholders. Replace them with real ones before launch.
