# ADR — `opscore_security.context_hmac_keys` without RLS

**Status:** Accepted for current architecture (2026-12-07)  
**Does not open migration 085** unless a schema change is proven necessary.

## Decision
Keep `opscore_security.context_hmac_keys` **without** ROW LEVEL SECURITY.

## Rationale
1. Keys are **not tenant-scoped rows**; they are platform verifier secrets (key_id, secret, validity window).
2. Tenant isolation for data tables is enforced via signed RLS context; key material must not be readable by `opscore_runtime` / `opscore_app`.
3. Migrations already `REVOKE ALL` on the table from `PUBLIC` and `opscore_runtime`, and grant SELECT only to the verifier owner role used by SECURITY DEFINER functions (`verified_rls_context` path).
4. Enabling RLS without a meaningful tenant policy would either block the definer path or require BYPASSRLS — both worse than privilege isolation.

## Controls that must remain true
- No `GRANT` of SELECT/INSERT/UPDATE/DELETE on `context_hmac_keys` to `opscore_runtime`, `opscore_app`, or PUBLIC
- Verifier functions remain SECURITY DEFINER with pinned `search_path`
- Item 21 live gate continues to fail if any **other** application table lacks RLS+FORCE, and continues to require privilege proof for this exception
- Future migrations must not re-grant table privileges to application login roles

## Explicit non-goals
- No migration 085 solely to "add RLS for optics"
- No ledger CLOSED claim for item 21 from this ADR alone

## Residual risk
A compromised database owner / superuser role can still read key material (true for any in-DB secret). Operational control: restrict owner credentials, rotate keys, prefer HSM/KMS if commercial scope requires it (external).
