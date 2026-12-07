# AegisTracker — Enterprise Bug Tracking, SLA & RBAC Security Platform

[![CI](https://github.com/AmirhosseinAlilu/aegistracker/actions/workflows/ci.yml/badge.svg)](https://github.com/AmirhosseinAlilu/aegistracker/actions/workflows/ci.yml)
[![PHP 8.4+](https://img.shields.io/badge/PHP-8.4%2B-blue.svg)](https://www.php.net/)
[![Laravel 12](https://img.shields.io/badge/Laravel-12.x-red.svg)](https://laravel.com/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB.svg)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.x-3178C6.svg)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

A security-first, full-stack enterprise issue tracking and SLA operations platform built with **Laravel 12 (PHP 8.4+)** and **React 19 + TypeScript + Tailwind CSS v4 (Vite)**. Designed to demonstrate production-grade application security, clean domain architecture, and real-time operational visibility.

## Business Value

- **Protect Customer Accounts & Admin Portals:** Stateful `HttpOnly` Sanctum sessions, RFC 6238 TOTP 2FA, recovery codes, and strict CSP mitigate XSS token theft and unauthorized escalation.
- **Meet Support SLAs Predictably:** Automated priority-to-deadline SLA tracking, MTTR executive analytics, and CWE-1236 formula-safe CSV reporting.
- **Audit Every Sensitive Change:** Immutable activity logging with IP masking gives compliance teams full visibility without leaking PII.

---

## Screenshots

| Executive Overview & Live SLA Monitor | Issue Tracker & SLA Filters | Role-Based Access Control (RBAC) Matrix |
| :---: | :---: | :---: |
| ![Executive Dashboard](docs/screenshots/executive-dashboard.png) | ![Issue Tracker & SLA](docs/screenshots/issue-tracker.png) | ![RBAC Access Matrix](docs/screenshots/rbac-matrix.png) |

```mermaid
flowchart LR
    Browser["React 19 + TS SPA (Vite)"] -->|"HttpOnly Encrypted Cookie + X-XSRF-TOKEN"| Proxy["Vite Proxy / Nginx Reverse Proxy"]
    Proxy -->|"/sanctum/csrf-cookie & /api/v1/*"| Sanctum["Sanctum Stateful SPA & Bearer Guard"]
    Sanctum -->|"CheckRolePermission + IssuePolicy"| Controllers["Versioned API V1 Controllers"]
    Controllers -->|"Services (SLA, RBAC, Analytics, CWE-1236 Export)"| DB[("SQLite / MySQL / PostgreSQL")]
    Controllers -->|"IssueObserver & AuditLoggerService"| Audit["Security Log & IP-Masked Audit Trail"]
```

---

## Core Capabilities & Security Engineering

- **HttpOnly Stateful SPA Sessions & CSRF Defense:** Browser clients authenticate using encrypted Laravel Sanctum `HttpOnly`, `SameSite=Lax` session cookies backed by `/sanctum/csrf-cookie` double-submit (`X-XSRF-TOKEN`) verification—eliminating `localStorage` / `sessionStorage` token theft vectors while retaining stateless Bearer token support for API integrations.
- **RFC 6238 Two-Factor Authentication (2FA):** TOTP enrollment with encrypted database secrets, hashed single-use recovery codes, challenge rate throttling, and TOTP time-slice replay protection.
- **Server-Enforced Native RBAC & IDOR Mitigation:** Dynamic role-permission matrix (`super_admin`, `developer`, `support_agent`, `reporter`) enforced via middleware and Laravel Policies (`IssuePolicy`), preventing privilege escalation on registration, SLA severity tampering by non-managers, and cross-user ticket enumeration (IDOR).
- **Spreadsheet Formula Injection Protection (CWE-1236):** Streaming UTF-8 BOM CSV exports neutralize leading `=`, `+`, `-`, `@`, control characters, and leading-whitespace formula triggers on both server (`IssueExportService`) and client utilities.
- **Automated SLA Engine & Executive Analytics:** Server-computed sequential tracking codes (`BUG-1001+`), severity-bound SLA deadlines (`Critical: 4h`, `High: 12h`, `Medium: 24h`, `Low: 72h`), cached 6-month trend rollups, and Mean Time to Resolve (MTTR) KPIs.
- **Security Telemetry, Strict CSP & Automated Backups:** Logs `401`, `403`, `429`, login failures, 2FA events, and RBAC toggles with last-octet IP masking for non-admin viewers; ships self-hosted Fontsource fonts compatible with `Content-Security-Policy: default-src 'self'`; includes `php artisan app:backup-database --verify --offsite` with SQLite integrity verification, SHA-256 checksums, and S3 offsite replication.

---

## Repository Structure

```text
├── src/                        # React 19 + TypeScript + Tailwind CSS v4 frontend
│   ├── components/             # AuthScreen, BugTrackerModule, RbacMatrixModule, AnalyticsModule,
│   │                           # ActivityLogModule, SecuritySettingsModule, CreateBugModal, PdfReportModal
│   ├── services/api.ts         # Stateful SPA cookie + CSRF client & resource mappers
│   ├── types/enterprise.ts     # Strict TypeScript domain contracts aligned 1:1 with Laravel API
│   └── utils/formatting.ts     # Date formatting, SLA countdowns, permission checks & CWE-1236 sanitizer
├── scripts/dev.mjs             # Concurrent local launcher for Laravel API + Vite SPA
├── vite.config.ts              # Vite build config + /api & /sanctum dev proxy
└── bugtracker-backend/         # Hardened Laravel 12 REST API (PHP 8.4+)
    ├── app/                    # Enums, Controllers (Api/V1), Requests, Resources, Policies, Services
    ├── deploy/                 # Production Nginx TLS/CSP template
    ├── database/               # Migrations & realistic enterprise English DatabaseSeeder
    └── tests/Feature/          # 38 feature security & integration tests
```

---

## Quick Start (Local Development)

### Prerequisites
- **PHP 8.4+** (with `pdo_sqlite`, `mbstring`, `openssl`, `intl`, `bcmath`) & **Composer 2+**
- **Node.js 22+** & **npm 10+**

### 1. Backend Setup
```bash
cd bugtracker-backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate:fresh --seed
```
> **Note:** Seeded account passwords are randomly generated unless `DEMO_SEED_PASSWORD` is configured in `bugtracker-backend/.env`. In `local` development mode, the sign-in page also displays a **Development Quick Switch** panel backed by `POST /api/v1/auth/demo-switch/{role}`, which is strictly disabled whenever `APP_ENV` is `production` or `staging`.

### 2. Frontend Setup
```bash
cd ..
npm install
cp .env.example .env.local
```

### 3. Run Full Stack Together
Start both the Laravel API (`http://127.0.0.1:8000`) and Vite SPA (`http://localhost:3000`) in one command:
```bash
npm run dev:full
```
Or start each service in a separate terminal:
```bash
# Terminal 1
cd bugtracker-backend && php artisan serve --host=127.0.0.1 --port=8000

# Terminal 2
npm run dev
```

---

## Running Verification Suites & Security Audits

```bash
# Backend security & integration suite + Composer vulnerability check
cd bugtracker-backend
php artisan test
composer audit

# Frontend TypeScript check, unit tests, production build & npm vulnerability check
cd ..
npm run lint
npm test
npm run build
npm audit
```

---

## Production Deployment Checklist

- Copy [`bugtracker-backend/.env.production.example`](bugtracker-backend/.env.production.example) and set `APP_ENV=production`, `APP_DEBUG=false`, `ALLOW_DEMO_SWITCH=false`, `SESSION_SECURE_COOKIE=true`, and your production `CORS_ALLOWED_ORIGINS` / `SANCTUM_STATEFUL_DOMAINS`.
- Serve the built frontend (`dist/`) behind Nginx/TLS using [`bugtracker-backend/deploy/nginx-bugtracker.conf.example`](bugtracker-backend/deploy/nginx-bugtracker.conf.example) pointing PHP web root strictly to `bugtracker-backend/public/`.
- Schedule daily verified offsite backups (`php artisan app:backup-database --verify --offsite`).
- API testing collection available at [`bugtracker-backend/postman_collection.json`](bugtracker-backend/postman_collection.json).

---

## Author & License

**Amirhossein Alilu** — Full-Stack Software Engineer ([GitHub](https://github.com/AmirhosseinAlilu))  
Licensed under the [MIT License](LICENSE).
