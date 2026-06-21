# MasterTech Connect — Cloudflare Migration

Migrating the [MasterTech Connect](https://master-tech-sync.base44.app) app from Base44's managed backend to Cloudflare infrastructure.

## Status

- [x] Discovery & audit of Base44 app
- [x] Migration plan written
- [ ] Phase 0: Export code from Base44 via GitHub integration
- [ ] Phase 1: Cloudflare project setup (Wrangler, D1, R2)
- [ ] Phase 2: Backend implementation (Workers + D1)
- [ ] Phase 3: Frontend adaptation (replace Base44 SDK)
- [ ] Phase 4: Data migration
- [ ] Phase 5: Deployment to Cloudflare
- [ ] Phase 6: Verification & cleanup

## Plan

See [`.hermes/plans/2026-06-20_base44-to-cloudflare-migration.md`](.hermes/plans/2026-06-20_base44-to-cloudflare-migration.md)

## Architecture

```
Base44 (current)                    Cloudflare (target)
┌──────────────┐                   ┌──────────────────┐
│ React SPA    │                   │ React SPA        │
│ (Vite)       │                   │ (Vite)           │
└──────┬───────┘                   └────────┬─────────┘
       │                                    │
       ▼                                    ▼
┌──────────────┐                   ┌──────────────────┐
│ Base44 SDK   │                   │ Custom API       │
│              │      ────►        │ Client (fetch)   │
└──────┬───────┘                   └────────┬─────────┘
       │                                    │
       ▼                                    ▼
┌──────────────┐                   ┌──────────────────┐
│ Base44       │                   │ Cloudflare       │
│ Backend      │                   │ Workers          │
│ • MongoDB    │      ────►        │ • D1 (SQLite)    │
│ • Auth       │                   │ • JWT Auth       │
│ • Functions  │                   │ • R2 (files)     │
│ • Realtime   │                   │ • Durable Objs   │
│ • Files      │                   │ • Pages (host)   │
└──────────────┘                   └──────────────────┘
```
