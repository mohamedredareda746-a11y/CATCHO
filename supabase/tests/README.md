# Supabase tests (pgTAP-style checks to run after applying migrations)

Run against a throwaway Supabase/Postgres instance:

```bash
psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/0001_init.sql
psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_checks.sql
```

`rls_checks.sql` asserts:
- orders are only visible to their customer / owning merchant members (RLS),
- `admin_audit_logs` rejects UPDATE/DELETE for the `authenticated` role,
- order totals satisfy the CHECK constraint (subtotal + delivery − discount),
- money columns reject negative values.

These are structural checks; application-level journeys are covered by
`docs/TESTING.md` and the Vitest suite (`npm test`).
