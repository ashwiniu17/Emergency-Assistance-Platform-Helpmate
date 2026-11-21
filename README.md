# Helpmate: Emergency Assistance Platform

Helpmate helps people in an emergency get organised help quickly. A member raises a structured request, their trusted contacts can be alerted, and responders registered on the platform can acknowledge, take and resolve it, while everyone follows progress live.

> **Important:** Helpmate does **not** automatically contact police, fire or ambulance services, and the app says so wherever it matters. In a life-threatening emergency call your local number first (**112** in India). The platform coordinates between members, their contacts and responders; it does not replace emergency services.

## Problem statement

In an emergency, people lose time deciding who to call, explaining where they are, and wondering whether anyone is coming. Existing "SOS" apps often fire a message and leave the sender guessing. Helpmate focuses on **coordination and visibility**: a prioritised queue for responders, honest delivery status for contact alerts, live request tracking, two-way messaging, and a clear audit trail.

## Features

All of these are implemented and exercised by automated tests or browser verification (see [Testing](#testing)).

| Area | What you get |
|---|---|
| **Emergency requests** | 8 categories × 4 severity levels, optional details, priority scoring, one active request per user (enforced by a DB constraint), cancel with reason, "I'm safe" resolve |
| **Live tracking** | Status tracker (waiting → acknowledged → assigned → in progress → resolved), full event timeline, auto-refresh |
| **Responder workflow** | Prioritised queue, claim a request, start response, resolve, message the requester |
| **Admin console** | Operations overview (stats, 7-day trend, category breakdown, responder workload, live map), assign / reassign responders, search · filter · sort · paginate all requests, user management (roles, deactivate/reactivate) |
| **Contact alerts** | Emails each contact that has an email address, with an optional map link and a one-time reply link. The request page shows the **real** delivery result per contact (`sent` / `failed` / `no email`) and any reply |
| **Location & privacy** | Location is requested only on user action, attached to one request, and **not stored at all** if the user declines. Per-request toggle plus a profile default |
| **Nearby help** | Hospitals, clinics, police, fire stations, pharmacies, blood banks from OpenStreetMap (server-side Overpass query, cached) with call and directions links |
| **Messaging** | Requester ↔ assigned responder/admin chat per request (closed once the request ends) |
| **Notifications** | In-app notifications for new requests (staff), status changes, assignments, messages, contact replies |
| **Accounts** | Email-OTP verified registration, secure login, profile + photo, blood group and medical notes (visible only to the owner, admins and the assigned responder), password change, full account deletion |
| **Reference content** | 100 first-aid guides (searchable, with "call emergency services" flags), national helplines, FAQ |

### Deliberately *not* included
- No automatic contact with public emergency services (no verified integration exists).
- No SMS/voice alerts and no real-time push (contacts are emailed; the web app polls every 5–15 s). WebSockets/SSE and an SMS provider are natural next steps.
- No background location tracking.

## Technology stack

| Layer | Choice |
|---|---|
| Frontend | React 19, React Router 7, Vite, Leaflet / react-leaflet, Recharts, lucide-react, plain CSS design system |
| Backend | Node.js 20+, Express 5 |
| Database | **MySQL 8** (MariaDB 10.6+ compatible) via `mysql2`, plain SQL migrations |
| Auth & security | bcrypt, JWT in an `httpOnly` `SameSite=Lax` cookie, Helmet (CSP), express-rate-limit, Zod validation |
| Email | Nodemailer (any SMTP provider) |
| Tests | Node's built-in test runner (API, real database) · Vitest + Testing Library (UI) |

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>React SPA] -- "REST/JSON + httpOnly cookie" --> A[Express API]
  A --> R[routes<br/>thin HTTP layer]
  R --> S[services<br/>business rules, RBAC, state machine]
  S --> D[(MySQL)]
  S --> M[SMTP]
  S --> O[Overpass API<br/>OpenStreetMap]
```

- **Same-origin by design.** In production Express serves both `/api` and the built React app, so the cookie session needs no CORS. In development Vite proxies `/api` to the API.
- **Layering.** `routes` parse/validate and call `services`; services own rules and SQL; middleware handles auth, validation, rate limits, errors.
- **Authorization lives in one place.** `permissionsFor()` in `requestService` decides what each role can do; the API enforces it and the UI simply renders the same flags.

### Request lifecycle

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> acknowledged: responder / admin
  pending --> assigned: claim / admin assigns
  acknowledged --> assigned
  acknowledged --> in_progress
  assigned --> in_progress: assigned responder
  in_progress --> resolved
  acknowledged --> resolved
  assigned --> resolved
  pending --> cancelled: owner / admin
  acknowledged --> cancelled
  assigned --> cancelled
  in_progress --> cancelled
  resolved --> [*]
  cancelled --> [*]
```

## Folder structure

```
helpmate/
├── .env.example            # all configuration, no secrets
├── package.json            # convenience scripts that call server/ and client/
├── server/
│   ├── src/
│   │   ├── app.js, server.js
│   │   ├── config/         # env validation, constants (categories, statuses, transitions)
│   │   ├── db/             # pool, migrate.js, seed.js, migrations/*.sql
│   │   ├── middleware/     # auth, validate, rateLimit, security (helmet/CORS/origin guard), errors
│   │   ├── routes/         # auth, profile, contacts, requests, notifications, nearby, admin, public
│   │   ├── services/       # business logic (request, auth, profile, contact, admin, nearby, email…)
│   │   ├── validators/     # Zod schemas
│   │   └── utils/          # AppError, logger, crypto helpers
│   ├── tests/              # API tests against a real MySQL/MariaDB database
│   └── uploads/            # profile photos (git-ignored)
└── client/
    └── src/
        ├── api/            # fetch wrapper
        ├── components/     # ui kit, layout (shell, nav), map, request widgets, charts
        ├── context/        # AuthContext
        ├── hooks/          # useFetch, usePolling, useGeolocation
        ├── pages/          # Landing, Auth, Dashboard, NewRequest, RequestDetail, Nearby, …, admin/
        ├── data/           # first-aid guides, helplines, constants
        └── styles/         # tokens, base, components, layout
```

## Database

MySQL 8 (or MariaDB 10.6+), InnoDB, `utf8mb4`. Schema is in `server/src/db/migrations/001_initial_schema.sql`.

```mermaid
erDiagram
  users ||--o{ emergency_contacts : has
  users ||--o{ emergency_requests : creates
  users ||--o{ emergency_requests : "is assigned"
  users ||--o{ notifications : receives
  users ||--o{ email_otps : verifies
  emergency_requests ||--o{ request_events : "audit trail"
  emergency_requests ||--o{ request_messages : has
  emergency_requests ||--o{ contact_notifications : alerts
  emergency_contacts ||--o{ contact_notifications : "alerted as"
```

Notable design points:
- Foreign keys everywhere with sensible `ON DELETE` rules (deleting an account cascades to its data).
- `emergency_requests.active_user_id` is a stored generated column with a `UNIQUE` index, so **a user can have only one open request, even under concurrent submissions**.
- `CHECK` constraints on coordinates; `ENUM`s for category, severity, status, role.
- Indexes for the queue (`status, priority_score, created_at`), per-user history and per-responder work.
- Emergency-contact reply tokens and OTP codes are stored **hashed** (SHA-256).
- All queries are parameterised; the pool disables multi-statement queries.

### Setup

```bash
mysql -u root -p <<'SQL'
CREATE DATABASE helpmate CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'helpmate'@'%' IDENTIFIED BY 'choose-a-strong-password';
GRANT ALL ON helpmate.* TO 'helpmate'@'%';
SQL
```

Put those credentials in `.env`, then `npm run db:migrate` (schema only) or `npm run db:setup` (schema + demo data).

> **Migrating from the original PostgreSQL version:** the old schema and data are not auto-converted (the data model changed substantially: roles, requests, events, notifications). Users re-register.

## Configuration

Copy `.env.example` to `.env` (project root). The server refuses to start without `DB_USER`, `DB_NAME` and a `JWT_SECRET` of ≥ 32 characters; in production it also requires SMTP settings. See `.env.example` for every option.

## Installation & running (development)

Requirements: Node.js 20+, MySQL 8 or MariaDB 10.6+.

```bash
git clone <your-repo-url> helpmate && cd helpmate
npm run install:all
cp .env.example .env            # then edit DB_* and JWT_SECRET
npm run db:setup                # migrations + demo data

# two terminals
npm run dev:server              # API on http://localhost:5000
npm run dev:client              # app on http://localhost:5173
```

**Demo accounts** (created by `db:setup`; development only, password `Helpmate@123` unless `SEED_PASSWORD` is set):

| Role | Email |
|---|---|
| Admin | `admin@helpmate.test` |
| Responder | `responder1@helpmate.test`, `responder2@helpmate.test` |
| Member | `user@helpmate.test`, `user2@helpmate.test`, `user3@helpmate.test` |

Without SMTP configured, signup OTP codes and contact alerts are **printed to the server console** and the UI tells the user that no email was delivered. Seeding refuses to run in production.

## API reference

Base path `/api`. JSON in/out. Auth is a cookie set by login/verify. Errors look like `{ "error": { "code", "message", "fields?" } }`. Lists return `{ items, page, pageSize, total }`.

| Method & path | Auth | Purpose |
|---|---|---|
| `POST /auth/register` | – | Create unverified account, email OTP |
| `POST /auth/verify-otp` | – | Verify code, start session |
| `POST /auth/resend-otp` | – | New code (30 s cooldown) |
| `POST /auth/login` · `POST /auth/logout` · `GET /auth/me` | – / – / any | Session |
| `GET/PATCH /profile` | any | Read / update profile, medical info, location default |
| `POST/DELETE /profile/avatar` | any | Upload (JPG/PNG/WebP ≤ 2 MB, signature-checked) / remove photo |
| `POST /profile/password` · `POST /profile/delete` | any | Change password · delete account (password required) |
| `GET/POST /contacts` · `PUT/DELETE /contacts/:id` | member | Emergency contacts (max 10) |
| `POST /requests` | any | Create request `{category, severity, description?, shareLocation, location?, notifyContacts}` |
| `GET /requests` | any (role-scoped) | List. Query: `status` (incl. `active`/`closed`), `severity`, `category`, `scope` (`mine`/`queue`), `q`, `sort` (`newest`/`oldest`/`priority`), `page`, `pageSize` |
| `GET /requests/active` | any | The caller's open request or `null` |
| `GET /requests/:id` | owner · admin · responder (assigned or unassigned open) | Detail + timeline + `permissions` |
| `POST /requests/:id/cancel` | owner · admin | Cancel `{reason?}` |
| `PATCH /requests/:id/status` | per state machine | `{status, note?}` |
| `POST /requests/:id/claim` | responder | Take an unassigned request |
| `POST /requests/:id/assign` | admin | `{responderId}` assign/reassign |
| `GET/POST /requests/:id/messages` | owner · admin · assigned responder | Chat (`?after=<id>` for incremental) |
| `GET /notifications` · `POST /notifications/:id/read` · `POST /notifications/read-all` | any | In-app notifications |
| `GET /nearby?lat&lng&radius` | any | Nearby facilities (radius 500–20000 m) |
| `GET /admin/stats` · `GET /admin/responders` · `GET /admin/users` · `PATCH /admin/users/:id` | admin | Operations data and user management |
| `GET/POST /respond/:token` | token | Emergency contact reply page data / reply `{response: available\|unavailable}` |
| `GET /health` | – | Liveness + DB check |

## Security

- Passwords hashed with bcrypt (cost 12); login does a constant-work compare for unknown emails; identical error for wrong email or password.
- Session in an `httpOnly`, `SameSite=Lax`, `Secure` (production) cookie. Nothing sensitive in `localStorage`. The user is re-loaded from the DB on every request, so role changes and deactivation apply immediately.
- Role-based authorization enforced server-side; objects you can't access return **404** (no IDOR).
- Zod validation on every input; unknown profile/admin fields are rejected (no mass assignment). Parameterised SQL only.
- Helmet with a strict CSP, CORS allow-list, an `Origin` check on mutating requests, tiered rate limits (auth, OTP, request creation, messaging, public links).
- OTPs: 6 digits, hashed, 10-min expiry, max 5 attempts. Contact reply links use random hashed tokens, are read-only on `GET`, and can only record "can help / can't help" (never resolve a request).
- Uploads: size cap, real file-signature check, random server-side names.
- Email HTML is escaped; React escapes all rendered content.
- Config is validated at startup; secrets only via environment variables.

## Testing

```bash
npm test                      # runs both suites
cd server && npm test         # 27 API tests against a real database
cd client && npm test         # 19 UI/unit tests
```

Server tests use a separate database (default `helpmate_test`; override with `TEST_DB_NAME`) and truncate it between tests, so give the DB user access to it:

```sql
CREATE DATABASE helpmate_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
GRANT ALL ON helpmate_test.* TO 'helpmate'@'%';
```

They cover auth/OTP, validation, RBAC and IDOR, the full request lifecycle and state machine, the one-active-request race, location privacy, messaging, contacts, email escaping, admin safeguards, avatar validation and the nearby service (with a mocked upstream).

## Deployment

Single-server (recommended to start): one Node process serves API + built UI.

1. Provision MySQL 8 (or a managed MySQL) and an SMTP provider.
2. Set environment variables from `.env.example` with `NODE_ENV=production`, a strong `JWT_SECRET`, your real `APP_URL` (**HTTPS**; the session cookie is `Secure`), SMTP settings, and `TRUST_PROXY=1` behind a reverse proxy/PaaS.
3. `npm run install:all && npm run build && npm run db:migrate`
4. `npm start` (behind Nginx/Caddy or a PaaS such as Render, Railway or Fly.io).
5. Mount a persistent volume at `UPLOAD_DIR` for profile photos, and create your first admin: register normally, then run  
   `UPDATE users SET role='admin' WHERE email='you@example.com';`
6. Monitor `GET /api/health`.

Never run `db:setup`/seed in production (it refuses unless `ALLOW_SEED=true`).

## Known limitations & roadmap

- Live updates use polling; WebSockets/SSE would reduce latency and load.
- Contact alerts are email-only; add an SMS/WhatsApp provider for faster reach.
- Nearby search depends on the public Overpass API and OSM data completeness.
- Helpline numbers are India-centric reference data; verify them for your region.
- Ideas: responder geofencing/ETA, multi-language UI, PWA/offline shell, audit-log export, Dockerfile + CI pipeline, browser E2E tests in CI.

## License

See [LICENSE](LICENSE).
