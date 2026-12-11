# Hanumant Holidays

**Explore • Experience • Memories**

Website and admin panel for Hanumant Holidays, a tour operator offering domestic and international holidays, group tours and yatras.

| Part | Folder | Stack |
| --- | --- | --- |
| Public website and admin panel (`/admin`) | [`frontend/`](frontend/) | Next.js 16, React 19, Tailwind CSS v4, TypeScript |
| API, database and background jobs | [`backend/`](backend/) | FastAPI, Python 3.12, PostgreSQL 16, SQLAlchemy 2, Alembic |

The site reads tours, destinations and settings from the API. The admin panel edits them, and the site refreshes the affected pages as soon as an edit is saved.

## What the site offers

| Domestic | International |
| --- | --- |
| Kerala, Goa, Char Dham, Leh – Ladakh, Kashmir, Himachal Pradesh, Nepal, Tirupati Yatra | Dubai, Bali, Thailand, Singapore, Vietnam, Bhutan |

There are 16 tours across these 14 destinations. Each tour is tagged with themes (Honeymoon, Family, Pilgrimage, Adventure, Beach, Hill station, Heritage, Group tours, Senior citizen, Wildlife), which drive the filters and the `/yatra`, `/honeymoon` and `/group-tours` pages. In the code and API the Domestic region is stored as `india`.

## Run it locally

You need **Node.js 20+**, **Python 3.12**, **PostgreSQL 16** and either [uv](https://docs.astral.sh/uv/) (recommended) or pip.

### 1. Backend (http://localhost:8000)

```bash
cd backend
cp .env.example .env
make secrets            # prints JWT_SECRET, FERNET_KEY, ...: paste them into .env
                        # also set ADMIN_EMAIL and ADMIN_PASSWORD in .env
createdb hanumant
make install migrate seed
make dev                # API docs at http://localhost:8000/docs
```

Without uv, use pip and the pinned requirement files:

```bash
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt      # or requirements.txt for production only
alembic upgrade head
python -m scripts.seed
uvicorn app.main:app --reload --port 8000
```

Or run the API, Postgres, Redis and a test mail inbox in Docker with `make up`.

### 2. Frontend (http://localhost:3000)

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Set these in `frontend/.env.local` to use the API:

```bash
API_URL=http://localhost:8000              # site and admin read from the API (server-side)
NEXT_PUBLIC_API_URL=http://localhost:8000  # enquiry forms post here from the browser
REVALIDATE_SECRET=<any long random string>
```

Set the same secret as `NEXT_REVALIDATE_SECRET` in `backend/.env` so that admin edits show on the site immediately. With `API_URL` empty, the site runs on its built-in sample data and doesn't need the backend.

### 3. Admin panel

Open http://localhost:3000/admin and sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `backend/.env`.

## Changing the tour catalogue

Day to day, edit tours, destinations, prices and dates in the admin panel.

The starting catalogue the database is seeded with lives in `frontend/src/lib/data/` (also the site's offline sample data). After changing it:

```bash
cd frontend && npm run export:catalog   # writes backend/seed/catalog.json
cd ../backend && make reset             # wipes and re-seeds the local database (refused in production)
```

## Checks

| | Command |
| --- | --- |
| Backend tests (128, real Postgres) | `cd backend && make test` |
| Backend lint and strict types | `cd backend && make lint typecheck` |
| Frontend types, lint and build | `cd frontend && npm run typecheck && npm run lint && npm run build` |

GitHub Actions runs the backend checks, security scans and a Docker build on every push ([`.github/workflows/backend.yml`](.github/workflows/backend.yml)).

## Deploying

- **Frontend:** Vercel (or any Node host). Set the root directory to `frontend` and add `API_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL` and `REVALIDATE_SECRET`.
- **Backend:** any container host (Render, Railway, Fly) using `backend/Dockerfile`, with managed Postgres. Set `ENV=production`, `FRONTEND_URL`, `NEXT_REVALIDATE_URL` (`https://<site>/api/revalidate`) and `NEXT_REVALIDATE_SECRET`, plus the production secrets listed in [backend/README.md](backend/README.md#deploying).

## Before launch

- Replace the placeholder contact details, branches, stats and testimonials: in the admin under **Settings** and **Testimonials**, or in `backend/scripts/seed.py` before seeding.
- Upload real photos for each destination and tour. The Nepal and Tirupati photos are placeholders.
- Add live Razorpay keys and the Razorpay webhook (see the backend README).
- Have the privacy, terms and cancellation policy text reviewed.

## More detail

- [frontend/README.md](frontend/README.md): pages, admin panel, how the site talks to the API.
- [backend/README.md](backend/README.md): API, data model, booking and payment flows, security, deployment.
