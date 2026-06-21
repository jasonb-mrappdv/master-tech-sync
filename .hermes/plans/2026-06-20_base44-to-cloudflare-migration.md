# MasterTech Connect: Base44 → Cloudflare Migration Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** Migrate the MasterTech Connect app (app ID: `6a1c741fd48b351a9eb746ea`) from Base44's managed backend to a self-hosted Cloudflare infrastructure, keeping the React frontend intact.

**URL:** https://master-tech-sync.base44.app

**Architecture:** Extract the React SPA frontend via Base44's GitHub integration, rebuild the backend on Cloudflare (D1 for database, Workers for API/auth/functions, R2 for file storage, Durable Objects for realtime), then deploy the frontend to Cloudflare Pages.

**Tech Stack:** React 19, Vite, TypeScript → Cloudflare Workers, D1 (SQLite), R2, Durable Objects, Cloudflare Pages

---

## Phase 0: Discovery & Audit

### Task 0.1: Connect Base44 App to GitHub
**Objective:** Export the app's full source code by linking it to a GitHub repo via Base44's GitHub integration.

**Steps:**
1. Log into Base44 dashboard at https://base44.app
2. Navigate to the MasterTech Connect app (ID: `6a1c741fd48b351a9eb746ea`)
3. Go to Settings → GitHub Integration
4. Connect to GitHub account `jasonb-mrappdv`
5. Create new repo `master-tech-sync` (or link to existing)
6. Trigger initial code sync from Base44 → GitHub
7. Clone the repo locally to `~/Documents/Claude/Projects/master-tech-sync/`

**Verification:** The repo contains a `base44/` directory with `config.jsonc`, entity definitions, function code, and a frontend `src/` directory.

### Task 0.2: Catalog the Full Data Model
**Objective:** Extract every entity, field, relationship, and auth rule from the Base44 project.

**Known entities (from JS bundle inspection):**
- **Work Orders**: `customer_name`, `customer_address`, `customer_city_state_zip`, `customer_phone`, `appliance_type`, `appliance_brand`, `appliance_model`, `appliance_serial`, `scheduled_date`, `visit_date`, `work_order_id`, `work_order_ref`, `status` (Upcoming/In Progress/Completed/Cancelled), `assigned_techs` (array)
- **Damage Reports**: CRUD with file attachments, linked to work orders
- **Learning Reports**: CRUD with file attachments
- **Assist Requests**: `status` (Open/In Progress/Resolved), `description`
- **Users/Team**: email, password hash, name, role (fieldtech, mastertech, admin)
- **Notifications**: linked to users

**Steps:**
1. Read all `.jsonc` entity definition files from `base44/entities/`
2. Read auth config from `base44/auth/`
3. Read connector config from `base44/connectors/`
4. Document every field, its type, validations, and relationships
5. Document all auth rules (row-level security, field-level permissions)

**Deliverable:** `docs/data-model.md` with complete schema documentation.

### Task 0.3: Catalog API Endpoints & Integrations
**Objective:** Identify all API calls the frontend makes to Base44's backend.

**Steps:**
1. Search the JS bundle for all `base44.app/api/` calls
2. Search for all SDK method calls (`entities.*.get`, `entities.*.list`, `entities.*.create`, `entities.*.update`, `entities.*.delete`, `auth.*`, `integrations.*`)
3. Identify all file upload/download endpoints (`media.base44.com`)
4. Identify realtime subscription channels
5. Check for any connected integrations (email, AI, Slack, etc.)
6. Check the Chrome Extension page for extension-specific functionality

**Deliverable:** `docs/api-inventory.md` listing every endpoint with method, path, and usage context.

### Task 0.4: Export Existing Data
**Objective:** Dump all existing production data from Base44 so it can be migrated.

**Steps:**
1. Use the Base44 SDK or API to export all records from each entity
2. Export all uploaded files from media.base44.com
3. Export user accounts (if self-hosted auth is available)
4. Save exports as JSON/CSV in `data/exports/`

**Deliverable:** `data/exports/` directory with complete data dumps.

---

## Phase 1: Cloudflare Project Setup

### Task 1.1: Initialize Wrangler Project
**Objective:** Create a Cloudflare Workers monorepo for the backend.

**Files to create:**
- `backend/wrangler.toml` — Workers + D1 + R2 + Durable Objects config
- `backend/package.json` — dependencies (hono, drizzle-orm, bcryptjs, jose)
- `backend/tsconfig.json`

**wrangler.toml template:**
```toml
name = "master-tech-sync-api"
main = "src/index.ts"
compatibility_date = "2025-06-20"

[[d1_databases]]
binding = "DB"
database_name = "master-tech-sync-db"
database_id = ""

[[r2_buckets]]
binding = "FILES"
bucket_name = "master-tech-sync-files"

[[durable_objects.bindings]]
name = "REALTIME"
class_name = "RealtimeDO"

[durable_objects]
bindings = [{ name = "REALTIME", class_name = "RealtimeDO" }]

[[migrations]]
tag = "v1"
```

**Verification:** `npx wrangler dev` starts a local worker.

### Task 1.2: Set Up D1 Database Schema
**Objective:** Design SQLite schema equivalent to Base44's MongoDB collections.

**Files to create:**
- `backend/src/db/schema.ts` — Drizzle ORM schema definitions
- `backend/drizzle/0000_initial.sql` — migration SQL

**Schema design (NoSQL → SQL mapping):**
```
work_orders:
  id TEXT PRIMARY KEY,
  customer_name TEXT NOT NULL,
  customer_address TEXT,
  customer_city_state_zip TEXT,
  customer_phone TEXT,
  appliance_type TEXT,
  appliance_brand TEXT,
  appliance_model TEXT,
  appliance_serial TEXT,
  scheduled_date TEXT,
  visit_date TEXT,
  status TEXT DEFAULT 'upcoming',
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))

work_order_assignees (junction):
  work_order_id TEXT REFERENCES work_orders(id),
  user_id TEXT REFERENCES users(id),
  PRIMARY KEY (work_order_id, user_id)

damage_reports:
  id TEXT PRIMARY KEY,
  work_order_id TEXT REFERENCES work_orders(id),
  title TEXT,
  description TEXT,
  severity TEXT,
  created_at TEXT,
  updated_at TEXT

damage_report_files:
  id TEXT PRIMARY KEY,
  report_id TEXT REFERENCES damage_reports(id),
  file_key TEXT NOT NULL,       -- R2 key
  file_name TEXT,
  content_type TEXT,
  size INTEGER,
  created_at TEXT

learning_reports:
  id TEXT PRIMARY KEY,
  title TEXT,
  description TEXT,
  created_at TEXT,
  updated_at TEXT

learning_report_files:
  id TEXT PRIMARY KEY,
  report_id TEXT REFERENCES learning_reports(id),
  file_key TEXT NOT NULL,
  file_name TEXT,
  content_type TEXT,
  size INTEGER,
  created_at TEXT

assist_requests:
  id TEXT PRIMARY KEY,
  description TEXT,
  status TEXT DEFAULT 'open',
  requester_id TEXT REFERENCES users(id),
  assigned_to_id TEXT REFERENCES users(id),
  created_at TEXT,
  updated_at TEXT

users:
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT,
  role TEXT DEFAULT 'fieldtech',
  created_at TEXT

sessions:
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id),
  token TEXT UNIQUE NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT
```

**Verification:** `npx wrangler d1 execute master-tech-sync-db --local --file=./drizzle/0000_initial.sql`

### Task 1.3: Set Up R2 Bucket
**Objective:** Create R2 bucket for file storage replacement.

**Steps:**
1. `npx wrangler r2 bucket create master-tech-sync-files`
2. Configure CORS for the bucket
3. Set up public access rules if needed

**Verification:** Upload a test file via `wrangler r2 object put`.

---

## Phase 2: Backend Implementation

### Task 2.1: Build Auth System
**Objective:** Replace Base44 auth with Cloudflare Workers-based JWT auth.

**Files to create:**
- `backend/src/auth/index.ts` — auth router (login, register, logout, me, reset-password)
- `backend/src/auth/middleware.ts` — JWT verification middleware
- `backend/src/auth/password.ts` — bcrypt hashing

**Endpoints:**
```
POST /api/auth/register     — { email, password, name }
POST /api/auth/login         — { email, password } → { token, user }
POST /api/auth/logout        — invalidate session
GET  /api/auth/me            — get current user
POST /api/auth/forgot-password — send reset email
POST /api/auth/reset-password  — { token, new_password }
```

**Auth flow:**
1. User logs in → server creates session in D1, returns JWT
2. JWT contains user ID, role, expires in 7 days
3. All API routes check JWT via middleware
4. Role-based access: admin > mastertech > fieldtech

**Verification:** `curl` the login endpoint, get a token, call `/api/auth/me`.

### Task 2.2: Build Work Orders API
**Objective:** CRUD API for work orders with filtering, search, and status management.

**Files to create:**
- `backend/src/routes/work-orders.ts`
- `backend/src/routes/work-orders.test.ts`

**Endpoints:**
```
GET    /api/work-orders          — list (with ?status=, ?search=, ?tech=, ?date= filters)
GET    /api/work-orders/:id      — get single
POST   /api/work-orders          — create
PATCH  /api/work-orders/:id      — update
DELETE /api/work-orders/:id      — delete
PATCH  /api/work-orders/:id/status — status transition
POST   /api/work-orders/:id/assign — assign tech(s)
```

**Verification:** Full CRUD cycle via curl, all filter combinations.

### Task 2.3: Build Damage Reports API
**Objective:** CRUD for damage reports with file upload to R2.

**Files to create:**
- `backend/src/routes/damage-reports.ts`
- `backend/src/routes/uploads.ts` — shared file upload handler

**Endpoints:**
```
GET    /api/damage-reports            — list
GET    /api/damage-reports/:id        — get with file URLs
POST   /api/damage-reports            — create (multipart with files)
PATCH  /api/damage-reports/:id        — update
DELETE /api/damage-reports/:id        — delete + cleanup R2 files
GET    /api/files/:key                — serve file from R2
POST   /api/upload                    — upload file to R2 → return key
```

**Verification:** Create report with image attachment, verify R2 upload, verify file retrieval.

### Task 2.4: Build Learning Reports & Assist Requests APIs
**Objective:** Apply the same CRUD pattern to remaining entities.

**Files to create:**
- `backend/src/routes/learning-reports.ts`
- `backend/src/routes/assist-requests.ts`

**Endpoints:** Same CRUD pattern as above.

**Verification:** CRUD cycle for each entity.

### Task 2.5: Build Team/Users API
**Objective:** User management for admins.

**Endpoints:**
```
GET    /api/users          — list team members (admin only)
GET    /api/users/:id      — get user profile
PATCH  /api/users/:id      — update user (role, name)
DELETE /api/users/:id      — deactivate user
```

**Verification:** Admin lists users, changes role.

---

## Phase 3: Frontend Adaptation

### Task 3.1: Replace Base44 SDK with New API Client
**Objective:** Swap out all Base44 SDK calls for fetch calls to Cloudflare Workers API.

**Files to modify:**
- Create `src/lib/api.ts` — API client replacing Base44 SDK
- Search for all `base44_` references and `entities.*.get` patterns
- Replace with typed API client calls

**API client design:**
```typescript
// src/lib/api.ts
const API_BASE = import.meta.env.VITE_API_URL || '/api';

class ApiClient {
  private token: string | null = localStorage.getItem('auth_token');
  
  async request<T>(method: string, path: string, body?: any): Promise<T> {
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(this.token && { Authorization: `Bearer ${this.token}` }),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new ApiError(res.status, await res.text());
    return res.json();
  }
  
  // Entity methods
  workOrders = {
    list: (filters?) => this.request('GET', '/work-orders' + toQuery(filters)),
    get: (id: string) => this.request('GET', `/work-orders/${id}`),
    create: (data) => this.request('POST', '/work-orders', data),
    update: (id, data) => this.request('PATCH', `/work-orders/${id}`, data),
    delete: (id) => this.request('DELETE', `/work-orders/${id}`),
  };
  
  // ... similar for other entities
  
  auth = {
    login: (email, password) => this.request('POST', '/auth/login', { email, password }),
    register: (data) => this.request('POST', '/auth/register', data),
    me: () => this.request('GET', '/auth/me'),
    logout: () => { localStorage.removeItem('auth_token'); this.token = null; },
  };
}
```

### Task 3.2: Adapt Auth UI
**Objective:** Update Login, Register, ForgotPassword, ResetPassword pages to use new auth API.

**Files to modify:**
- `src/pages/Login.tsx` (or equivalent)
- `src/pages/Register.tsx`
- `src/pages/ForgotPassword.tsx`
- `src/pages/ResetPassword.tsx`
- Auth context/provider if exists

**Steps:**
1. Replace Base44 `auth.login()` / `auth.register()` calls
2. Store JWT token in localStorage instead of `base44_access_token`
3. Update auth state management
4. Update protected route guards

### Task 3.3: Adapt Work Orders UI
**Objective:** Update work orders list, detail, create/edit forms.

**Files to modify:** All work-order related components identified in the frontend source.

**Steps:**
1. Replace `entities.work_orders.list()` → `api.workOrders.list()`
2. Update data shape if field names changed (keep them the same if possible)
3. Update realtime subscriptions to use WebSocket/Durable Objects or polling

### Task 3.4: Adapt Damage Reports, Learning Reports, Assist UI
**Objective:** Same pattern for all remaining pages.

**Files to modify:** All page components for each entity.

### Task 3.5: Update File Uploads
**Objective:** Point file uploads to Cloudflare R2 instead of media.base44.com.

**Steps:**
1. Replace `integrations.upload()` calls with direct R2 presigned URL upload or multipart to Worker
2. Update image/file URLs in UI to use Cloudflare R2 URLs

### Task 3.6: Remove Base44 Dependencies
**Objective:** Clean up all Base44-specific code.

**Steps:**
1. Remove Base44 SDK npm package
2. Remove `base44_access_token` references
3. Remove app ID references (`6a1c741fd48b351a9eb746ea`)
4. Remove Base44 analytics/logging calls (`/api/app-logs/...`)
5. Remove unused connectors/integrations

---

## Phase 4: Data Migration

### Task 4.1: Transform Exported Data
**Objective:** Convert Base44 JSON exports to SQL INSERT statements.

**Files to create:**
- `scripts/migrate-data.ts` — read JSON exports, transform to SQL
- `data/exports/` — source JSON files
- `data/transformed/` — SQL insert files

**Transformations needed:**
- MongoDB `_id` → SQLite `id` (UUIDs)
- Nested objects → flat columns or JSON columns
- Arrays (like assigned_techs) → junction tables
- Timestamps → ISO 8601 strings
- File references → R2 keys

**Verification:** Dry-run with `--local` flag against local D1.

### Task 4.2: Import Data to D1
**Objective:** Load transformed data into production D1.

**Steps:**
1. Backup current D1 state
2. Run SQL inserts via `wrangler d1 execute --remote`
3. Verify row counts match source exports
4. Verify referential integrity

### Task 4.3: Migrate Files to R2
**Objective:** Transfer all media files from media.base44.com to R2.

**Steps:**
1. List all files from export data
2. Download each file from `media.base44.com/images/public/6a1c741fd48b351a9eb746ea/...`
3. Upload to R2 with matching keys
4. Update file reference paths in D1

**Verification:** Random sample of 10 files — verify they load from R2.

---

## Phase 5: Deployment

### Task 5.1: Deploy Backend Workers
**Objective:** Deploy all Workers to Cloudflare.

**Steps:**
1. `npx wrangler deploy` — deploy API worker
2. `npx wrangler d1 execute master-tech-sync-db --remote --file=./drizzle/0000_initial.sql`
3. Configure custom domain: `api.mastertechconnect.com` (or whatever the user wants)
4. Set environment variables (JWT secret, etc.)

### Task 5.2: Deploy Frontend to Cloudflare Pages
**Objective:** Build and deploy the React frontend.

**Steps:**
1. Update `vite.config.ts` with Cloudflare Pages adapter if needed
2. Set `VITE_API_URL` to point to the deployed Worker URL
3. `npm run build`
4. `npx wrangler pages deploy dist/`
5. Configure custom domain: `mastertechconnect.com`

### Task 5.3: Configure DNS & SSL
**Objective:** Point the domain to Cloudflare and enable HTTPS.

**Steps:**
1. If domain is not on Cloudflare, transfer DNS to Cloudflare
2. Add CNAME/A records for the Pages project and Worker
3. Verify SSL certificates auto-provision
4. Test: `curl https://mastertechconnect.com` returns the app

---

## Phase 6: Verification & Cleanup

### Task 6.1: End-to-End Smoke Test
**Objective:** Verify the entire app works on Cloudflare.

**Test checklist:**
- [ ] Visit homepage — loads without errors
- [ ] Register a new account — success
- [ ] Login — JWT stored, redirected to app
- [ ] View work orders — data loads
- [ ] Filter work orders by status — correct results
- [ ] Create a new work order — saved to D1
- [ ] Edit a work order — changes persist
- [ ] Upload a file to damage report — stored in R2, viewable
- [ ] Create assist request — shows in list
- [ ] Real-time updates (if implemented) — live refresh
- [ ] Mobile view — responsive layout works
- [ ] Console — no errors

### Task 6.2: Performance Check
**Objective:** Verify performance is acceptable.

**Steps:**
1. Run Lighthouse audit on key pages
2. Check Worker response times in Cloudflare dashboard
3. Verify D1 query performance with production data volume

### Task 6.3: Cleanup Base44
**Objective:** Once migration is verified, decommission the Base44 app.

**Steps:**
1. Keep Base44 app running for 1 week as fallback
2. Set up redirect from master-tech-sync.base44.app to new domain
3. After 1 week with no issues, archive/delete Base44 app
4. Cancel Base44 subscription if no other apps depend on it

---

## Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Base44 GitHub export doesn't include full source | Can't access frontend code | Use browser dev tools to extract React component tree; recreate from scratch if needed |
| MongoDB → SQLite schema mismatch | Data loss or query issues | Use JSON columns for flexible fields; test thoroughly with real data |
| Realtime features break | Live updates stop working | Implement WebSocket via Durable Objects; fallback to polling |
| Base44 file URLs expire | Lost media files | Export all files ASAP before migration |
| Auth migration causes login issues | Users locked out | Implement password reset flow early; test with subset of users |
| Cloudflare free tier limits | Performance/cost issues | Monitor usage; upgrade if needed (Workers Paid: $5/mo) |

## Open Questions

1. **Domain:** What domain should the migrated app use? (mastertechconnect.com? something else?)
2. **Chrome Extension:** What does the Chrome Extension page do? Does it require special backend support?
3. **Email:** Does the app send emails (password reset, notifications)? If so, need to set up a transactional email provider (Resend, MailChannels via Workers).
4. **Realtime:** Is realtime critical? The work orders page seemed to load fine via REST. We can start with polling and add WebSockets later.
5. **Data volume:** How many work orders, damage reports, users exist? This affects migration approach.
6. **Base44 plan:** Are you on a paid plan that allows GitHub/code export? Free plans may not have this feature.

---

## File Map

```
~/Documents/Claude/Projects/master-tech-sync/
├── .hermes/plans/
│   └── 2026-06-20_base44-to-cloudflare-migration.md   ← THIS FILE
├── docs/
│   ├── data-model.md            ← Task 0.2 deliverable
│   ├── api-inventory.md         ← Task 0.3 deliverable
│   └── architecture.md          ← Cloudflare architecture diagram
├── data/
│   ├── exports/                 ← Raw Base44 data dumps
│   └── transformed/             ← SQL-ready data
├── backend/
│   ├── wrangler.toml
│   ├── package.json
│   ├── tsconfig.json
│   ├── drizzle/
│   │   └── 0000_initial.sql
│   └── src/
│       ├── index.ts             ← Main worker entry
│       ├── db/
│       │   └── schema.ts        ← Drizzle schema
│       ├── auth/
│       │   ├── index.ts         ← Auth routes
│       │   ├── middleware.ts     ← JWT middleware
│       │   └── password.ts      ← Hashing
│       ├── routes/
│       │   ├── work-orders.ts
│       │   ├── damage-reports.ts
│       │   ├── learning-reports.ts
│       │   ├── assist-requests.ts
│       │   ├── users.ts
│       │   └── uploads.ts
│       └── lib/
│           ├── api-client.ts    ← Shared API utilities
│           └── errors.ts        ← Error handling
├── frontend/                    ← Exported from Base44
│   ├── src/
│   │   ├── lib/
│   │   │   └── api.ts           ← New Cloudflare API client
│   │   ├── pages/
│   │   └── components/
│   ├── vite.config.ts
│   └── package.json
└── scripts/
    └── migrate-data.ts          ← Data migration script
```

---

## Effort Estimate

| Phase | Tasks | Estimated Effort |
|-------|-------|------------------|
| Phase 0: Discovery | 0.1–0.4 | 2–4 hours |
| Phase 1: CF Setup | 1.1–1.3 | 1–2 hours |
| Phase 2: Backend | 2.1–2.5 | 4–8 hours |
| Phase 3: Frontend | 3.1–3.6 | 4–6 hours |
| Phase 4: Data Migration | 4.1–4.3 | 1–3 hours |
| Phase 5: Deployment | 5.1–5.3 | 1–2 hours |
| Phase 6: Verify | 6.1–6.3 | 1–2 hours |
| **Total** | **24 tasks** | **14–27 hours** |

---

## Prerequisites (Before Starting)

1. **Base44 account access** — must be able to log into https://base44.app as the app owner
2. **Base44 plan** — must support GitHub integration (Builder plan or higher)
3. **Cloudflare account** — with Workers Paid plan ($5/mo) for D1 and Durable Objects
4. **Domain** — a domain managed on Cloudflare (for Pages + Workers routes)
5. **GitHub** — jasonb-mrappdv account (confirmed logged in)
6. **Node.js** — v20+ with npm
7. **Wrangler CLI** — `npm install -g wrangler`
