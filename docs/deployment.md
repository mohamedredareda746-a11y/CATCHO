# Catch — Deployment

## Environments
- **Local dev:** `npm install && npm run dev` (binds 0.0.0.0:3000). Data persists in `data/db.json` (auto-seeded demo dataset, labelled).
- **Staging:** production build served on `:3100` with its own env, database, uploads and build
  dir (`.next-prod/`). Fully reproducible from the repo: `npm run staging:seed` recreates the
  staging database from the app seeder. Step-by-step: `docs/staging.md`.
- **Production:** Next.js standalone/Node server (or Vercel) + Supabase (Postgres/Auth/Storage).

## Quality gates (must pass before any deploy)

```bash
npm run typecheck   # tsc --noEmit (strict)
npm run lint        # next lint (ESLint, next/core-web-vitals)
npm test            # vitest run (money, RBAC, ranking, Zod schemas, UI components)
npm run build       # production build
```

## Production steps

1. **Create the Supabase project** (region closest to Morocco, e.g. eu-west-3).
2. **Apply schema:** `supabase db push` (or psql `supabase/migrations/0001_init.sql`), then `supabase/seed.sql`.
3. **Auth:** enable Email provider in Supabase Auth; configure redirect URLs for the production origin.
4. **Storage:** create `product-images` (public) and `verification-documents` (private) buckets; align policies with `0001_init.sql`.
5. **Environment variables** (`.env.example`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server-only), `CATCH_SESSION_SECRET`, `NEXT_PUBLIC_SITE_URL`.
6. **Switch persistence:** implement the Supabase repository behind `src/lib/db.ts`'s interface (clients in `src/lib/supabase/`), keep handlers unchanged.
7. **Payments (later, real provider only):** implement `src/lib/payments.ts`, set `PAYMENT_PROVIDER=configured` + secrets. Never simulate.
8. **Deploy:** `npm run build && npm start` on the chosen host; put the app behind HTTPS; set `NEXT_PUBLIC_SITE_URL` to the canonical origin so QR links resolve correctly.

## Notes
- `.next/` and `data/db.json` are git-ignored build/runtime artifacts.
- Supabase migration `0001_init.sql` and the local JSON adapter model the **same** collections; keep them in sync when evolving the schema (see `docs/database.md`).
- Timezone `Africa/Casablanca`, currency MAD throughout.
