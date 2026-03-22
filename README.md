# NFX Policies — Backend API

Express + TypeScript backend for the NFX Policies enterprise policy management system.

## Prerequisites

- Node.js 20+
- A Supabase project (PostgreSQL)
- (Optional) Azure AD app registration for SharePoint integration

## Setup

### 1. Install dependencies

```bash
cd backend
npm install
```

### 2. Configure environment variables

```bash
cp .env.example .env
```

Edit `.env` and fill in the required values:

| Variable | Required | Description |
|---|---|---|
| `NODE_ENV` | Yes | `development` or `production` |
| `PORT` | No | HTTP port (default: 4000) |
| `JWT_SECRET` | Yes | Random secret for signing JWTs (min 32 chars recommended) |
| `SUPABASE_URL` | Yes | Your Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Service role key — bypasses RLS, keep secret |
| `SHAREPOINT_TENANT_ID` | SharePoint only | Azure AD tenant ID |
| `SHAREPOINT_CLIENT_ID` | SharePoint only | App registration client ID |
| `SHAREPOINT_CLIENT_SECRET` | SharePoint only | App registration client secret |
| `SHAREPOINT_SITE_ID` | SharePoint only | SharePoint site ID |
| `SHAREPOINT_DRIVE_ID` | SharePoint only | SharePoint document library drive ID |
| `SYNC_SECRET` | Yes | Shared secret for the `/api/internal/sync-sharepoint` endpoint |
| `CORS_ORIGINS` | No | Comma-separated allowed origins (default: `http://localhost:3000`) |

### 3. Run database migrations

Connect to your Supabase project's SQL editor (or use `psql`) and run the migration files in order:

```sql
-- Run each file in src/db/migrations/ in numerical order:
\i src/db/migrations/001_create_users.sql
\i src/db/migrations/002_create_policies.sql
\i src/db/migrations/003_create_policy_acknowledgements.sql
\i src/db/migrations/004_create_acknowledgement_audit_log.sql
\i src/db/migrations/005_create_sync_logs.sql
```

### 4. Seed initial users (development only)

```bash
npm run seed
```

This creates:
- `admin@nfx.com` / `password` (role: admin)
- `user@nfx.com` / `password` (role: employee)

The seed script will not run if `NODE_ENV=production`.

### 5. Start development server

```bash
npm run dev
```

The server starts on `http://localhost:4000` with hot-reload.

### 6. Build for production

```bash
npm run build
npm start
```

## API Reference

### Authentication

| Method | Route | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/login` | None | Issue JWT token |
| `POST` | `/api/auth/logout` | None | Stateless logout (client discards token) |

**Login request:**
```json
{ "email": "user@nfx.com", "password": "password" }
```

**Login response:**
```json
{
  "success": true,
  "data": {
    "token": "<jwt>",
    "user": { "id": "...", "email": "...", "name": "...", "role": "employee" }
  }
}
```

All protected routes require `Authorization: Bearer <token>`.

### Policies

| Method | Route | Auth | Description |
|---|---|---|---|
| `GET` | `/api/policies` | Employee+ | List policies (paginated) |
| `GET` | `/api/policies/:id` | Employee+ | Get single policy with acknowledgement state |

**Query params for list:** `page`, `limit`, `search`, `category`, `department`, `status`, `date_from`, `date_to`

### Acknowledgements

| Method | Route | Auth | Description |
|---|---|---|---|
| `POST` | `/api/acknowledgements` | Employee+ | Acknowledge a policy |

**Body:** `{ "policy_id": "<uuid>" }`

### Admin

All admin routes require `role: admin`.

| Method | Route | Auth | Description |
|---|---|---|---|
| `GET` | `/api/admin/users` | Admin | List all users (no password_hash) |
| `GET` | `/api/admin/acknowledgements` | Admin | List all acknowledgements with filters |
| `GET` | `/api/admin/policies/compliance-summary` | Admin | Per-policy compliance rates |
| `GET` | `/api/admin/sync-logs` | Admin | SharePoint sync history |

### Internal

| Method | Route | Auth | Description |
|---|---|---|---|
| `POST` | `/api/internal/sync-sharepoint` | `x-sync-secret` header | Trigger SharePoint sync |

### Health

| Method | Route | Description |
|---|---|---|
| `GET` | `/health` | Returns `{ status: "ok" }` |

## Response Envelope

All responses use a consistent envelope:

**Success:**
```json
{ "success": true, "data": { ... }, "meta": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 } }
```

**Error:**
```json
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [] } }
```

## Rate Limiting

The login endpoint is protected by a sliding-window rate limiter: max 5 failed attempts per IP per 15 minutes. On block, the response includes a `Retry-After` header and `retryAfterSeconds` in the error body.
