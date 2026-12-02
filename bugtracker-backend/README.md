# Enterprise Bug Tracker, SLA Ticketing & Dynamic RBAC API (Laravel 12)

[![PHP Version](https://img.shields.io/badge/PHP-8.4%2B-blue.svg)](https://www.php.net/)
[![Laravel Version](https://img.shields.io/badge/Laravel-12.x-red.svg)](https://laravel.com/)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](../LICENSE)

An API-first, strictly typed (`declare(strict_types=1);`) **Laravel 12** & **PHP 8.4+** backend powering enterprise issue tracking, SLA enforcement, TOTP two-factor authentication, dynamic RBAC governance, formula-hardened CSV exports, and encrypted offsite database backups.

---

## Architecture Overview

```mermaid
flowchart TD
    Client["React SPA / API Client"] -->|Cookie + X-XSRF-TOKEN or Bearer Token| Sanctum["Sanctum Stateful / Token Guard"]
    Sanctum -->|Authenticated User| RBAC["CheckRolePermission & IssuePolicy"]
    RBAC -->|Authorized| Controller["V1 API Controllers"]
    RBAC -->|Denied| Denied403["403 Forbidden + Audit Log"]
    Controller -->|Business Logic| Service["Service Layer (SLA, RBAC, Analytics, Export, TOTP)"]
    Service -->|Queries| DB[("SQLite / MySQL / PostgreSQL")]
    DB -->|Model Events| Observer["IssueObserver"]
    Observer -->|Before/After Diff| AuditLog["Activity Logs & Security Channel"]
```

---

## Key Features & Security Controls

### 1. Native Dynamic RBAC & Policy Enforcement
- Built cleanly on normalized Eloquent tables (`roles`, `permissions`, `role_permission`).
- **Live Permission Matrix (`GET /api/v1/rbac/matrix`, `POST /api/v1/rbac/toggle-permission`):** Toggle role capabilities dynamically with built-in lockout protection preventing `Super Admin` from revoking `manage_permissions`.
- **Policy Guardrails (`IssuePolicy`):** Enforces reporter ownership scoping (IDOR protection) and restricts severity/SLA metadata mutations (`updateMetadata`) to privileged roles.

### 2. Automated SLA Engine & Kanban Board
- Auto-assigns sequential tracking IDs (`BUG-1001`, `BUG-1002`, ...).
- Authoritative server-side SLA windows per severity:
  | Severity | SLA Window |
  | :--- | :--- |
  | `critical` | **4 hours** |
  | `high` | **12 hours** |
  | `medium` | **24 hours** |
  | `low` | **72 hours** |
- Supports both paginated listings (`GET /api/v1/issues`) and capped 4-column Kanban aggregation (`?view=kanban`).

### 3. Authentication, Stateful SPA Cookies & RFC 6238 2FA
- Supports encrypted `HttpOnly`, `SameSite=Lax` SPA sessions via `/sanctum/csrf-cookie` + `X-XSRF-TOKEN` validation alongside stateless Sanctum personal access tokens.
- Full account lifecycle: registration (locked to lowest-privilege `reporter`), login, logout, password reset with anti-enumeration & session revocation, password rotation, and TOTP 2FA with encrypted secrets, hashed recovery codes, and slice replay prevention.

### 4. Formula-Hardened CSV Streaming & Security Audit Trail
- Streams UTF-8 BOM CSV exports via `GET /api/v1/exports/issues-csv` with CWE-1236 sanitization escaping leading `=`, `+`, `-`, `@`, whitespace, and control bytes.
- Records issue lifecycle before/after diffs (`IssueObserver`) plus security alerts (`401`, `403`, `429`, failed logins, 2FA failures, RBAC changes) with automated IP masking for non-admin viewers.

---

## Local Setup & Verification

```bash
composer install
composer audit
cp .env.example .env
php artisan key:generate
php artisan migrate:fresh --seed
php artisan test
php artisan app:backup-database --verify
php artisan serve --host=127.0.0.1 --port=8000
```

See the root [`README.md`](../README.md) for full-stack startup instructions and production deployment templates ([`.env.production.example`](.env.production.example), [`deploy/nginx-bugtracker.conf.example`](deploy/nginx-bugtracker.conf.example)).
