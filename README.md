# FarmOS — Smart Dairy & Cattle Farm Management Platform

> Full-stack multi-farm dairy and cattle management application built with a **PHP Laravel 12 REST API**, **PostgreSQL (Supabase)**, and a **React Native (Expo + TypeScript)** Android app.

![FarmOS UI Design](assets/FarmOS_UI_Design.png)

---

## Key Features

- **Multi-Farm & Role-Based Access Control (RBAC)**
  - Separate experiences inside a single app for **Farm Owner (Admin)**, **Farm Staff**, and **Veterinarian (Doctor)**.
  - Strict tenant isolation scoped by `farm_id` on every server-side query.
  - Custom SHA-256 hashed bearer-token authentication with expiry, revocation, rate limiting, and per-farm single-active Admin session locking.
  - Owner-only registration with email verification codes; Staff and Doctor accounts provisioned with one-time temporary passwords and forced first-login password change.

- **Dedicated Multi-Farm Doctor Panel**
  - Doctors can manage multiple assigned farms in a thread-based inbox with unread badges, clinical status views, automatic alerts on visits/health/vaccinations, and one-tap resolution actions.

- **Core Farm Operations**
  - **Herd Management:** Animal profiles, tags, breeds, purchase/sale details, lifecycle status, and complete chronological history.
  - **Milk Production & Sales:** Daily morning/evening production tracking, customer-linked milk sales, partial/outstanding payment tracking, and audit reasons on edits.
  - **Feed & Inventory:** Feed types, purchases, daily consumption, traceable stock movements, low-stock alerts, and negative-stock protection.
  - **Veterinary & Breeding:** Doctor visits, health records, medicine usage with vet-recorded milk withdrawal warnings, vaccination schedules, and breeding/calving tracking.
  - **Finance & Analytics:** Idempotent auto-linked income/expense ledger (no double entry), profit/loss summaries, and **16 dynamic reports** with Monthly, Quarterly, and Yearly filters.

- **Workflow Safety & Auditability**
  - Staff edit-approval workflow (`edit_requests`) for sensitive records.
  - Immutable activity logs and database transactions across stock and financial mutations.
  - Verified with **PHPUnit feature tests** (in-memory SQLite) and strict **TypeScript** checks.

---

## Architecture

```text
React Native App (Expo + TypeScript)
            |
            | HTTPS REST API (Authorization: Bearer <token>)
            v
Laravel 12 REST API (Thin Controllers -> Services -> Eloquent)
            |
            | Token Auth, RBAC, Tenant Scope, Transactions, Audit Logs
            v
PostgreSQL Database (Supabase Cloud)
```

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Mobile App** | React Native, Expo, TypeScript, React Navigation, Expo SecureStore |
| **Backend API** | PHP 8.2+, Laravel 12, modular domain routes, Service layer |
| **Database** | PostgreSQL (Supabase Cloud in production; SQLite in-memory for tests) |
| **Auth & Security** | Custom SHA-256 hashed bearer tokens, server-side RBAC, rate limiting, security headers |
| **Testing** | PHPUnit feature test suite, TypeScript strict type checking |

---

## Repository Structure

```text
FarmOS/
├── assets/
│   └── FarmOS_UI_Design.png      # UI design showcase
├── backend/
│   ├── app/
│   │   ├── Events/               # Domain events & listeners
│   │   ├── Http/Controllers/Api/ # Thin CRUD-only API controllers
│   │   ├── Http/Middleware/      # Token auth, permissions, headers, request ID
│   │   ├── Models/               # Eloquent models
│   │   └── Services/             # Business logic, stock/finance idempotency, auth
│   ├── database/migrations/      # Relational schema migrations
│   ├── database/seeders/         # Local dev seeders (env-driven, no hardcoded secrets)
│   ├── routes/api/               # Modular domain route files
│   ├── tests/Feature/            # Automated feature tests
│   └── .env.example              # Environment template (no real credentials)
└── mobile/
    ├── src/
    │   ├── api/                  # API client with retry & concurrency control
    │   ├── components/           # Reusable UI components
    │   ├── context/              # Auth state context
    │   ├── navigation/           # Auth & role-based tab/stack navigators
    │   ├── screens/              # Admin, Staff, and Doctor screens
    │   ├── storage/              # SecureStore token storage
    │   └── theme/                # Light/dark theme tokens
    ├── scripts/start-lan.js      # Auto-detects LAN IP for Expo dev server
    ├── metro.config.js           # Dev proxy forwarding /api/* to Laravel
    └── .env.example              # Mobile env template
```

---

## Getting Started (Local Development)

### Prerequisites
- PHP 8.2+, Composer
- Node.js 18+, npm
- PostgreSQL (or Supabase PostgreSQL)

### 1. Backend Setup
```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
# Configure your DB_* values inside .env
php artisan migrate
php artisan serve --host=0.0.0.0 --port=8000
```

> **Optional local demo data:** Run `php artisan db:seed` in `local` mode only. Seeders refuse to run in production and either read `FARMOS_DEMO_ADMIN_PASSWORD` / `FARMOS_DEMO_STAFF_PASSWORD` / `FARMOS_DEMO_DOCTOR_PASSWORD` from your local `.env` or generate random passwords printed to the console.

### 2. Mobile App Setup
```bash
cd mobile
npm install
cp .env.example .env
# In development, metro.config.js proxies /api/* to http://127.0.0.1:8000
npm start
```

### 3. Running Tests
```bash
# Backend feature tests (uses in-memory SQLite — never touches your live database)
cd backend
DB_CONNECTION=sqlite DB_DATABASE=:memory: php vendor/bin/phpunit

# Mobile TypeScript check
cd mobile
npx tsc --noEmit
```

---

## API Overview (`/api/v1`)

| Domain | Endpoints |
| :--- | :--- |
| **Health & Auth** | `GET /health`, `POST /auth/login`, `POST /auth/register`, `POST /auth/verify-email`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/heartbeat` |
| **Dashboard & Animals** | `GET /dashboard`, `GET\|POST /animals`, `GET\|PUT /animals/{id}`, `GET /animals/{id}/history` |
| **Milk & Sales** | `GET\|POST /milk-productions`, `GET\|POST /customers`, `GET\|POST /milk-sales` |
| **Feed & Inventory** | `GET\|POST /feed-types`, `GET\|POST /feed-purchases`, `GET\|POST /feed-consumptions`, `GET\|POST /inventory-items`, `GET\|POST /stock-movements` |
| **Veterinary & Breeding** | `GET\|POST /doctors`, `GET\|POST /doctor-visits`, `GET\|POST /health-records`, `GET\|POST /medicines`, `GET\|POST /medicine-usages`, `GET /milk-withdrawals`, `GET\|POST /vaccinations`, `GET\|POST /breeding-records` |
| **Doctor Panel** | Assigned farm threads, clinical status, alerts, and resolution endpoints under `/doctor-panel/*` |
| **Finance & Reports** | `GET\|POST /finance/transactions`, `GET /finance/summary`, `GET /reports`, `GET /reports/{key}` |
| **Admin & Notifications** | `GET\|POST /admin/users`, `GET /admin/activity-logs`, `GET /notifications`, `GET\|POST /reminders`, `GET\|POST /edit-requests` |

---

## Security Notes

- No real credentials, `.env` files, databases, or API keys are committed to this repository.
- Passwords are hashed with bcrypt; bearer tokens and verification codes are stored strictly as SHA-256 hashes.
- Mobile tokens are stored exclusively in OS keystore-backed secure storage (`expo-secure-store`).
- All authorization, tenant isolation, and validation rules are enforced server-side in Laravel.
