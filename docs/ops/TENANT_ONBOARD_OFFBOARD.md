# Tenant onboard / offboard (engineering procedure)

## Onboard
1. Create organization row and owner membership under signed tenant context.
2. Seed tenant branding map (authenticated only; no public tenant leak).
3. Issue invitation token / `opscore://server/<origin>` invite for mobile.
4. Confirm RLS: new tenant cannot read other organizations.
5. Optional: demo seed is fail-closed against production targets.

## Offboard
1. Disable login / revoke sessions for tenant users.
2. Export required evidence if contractually required.
3. Soft-delete or archive tenant-owned rows per retention policy.
4. Revoke invitation tokens and mobile server bindings.
5. Confirm no residual access via API under former credentials.

## Evidence on main
- `backend/test/team3_white_label_demo_contract.test.js`
- `backend/test/tenant-isolation-matrix.test.js`
- Mobile invite/QR: `mobile/src/server-config.js`, `mobile/src/components/LoginGate.js`

Live customer DNS/TLS cutover and signed commercial offboard remain operational residuals (items 163/171 commercial sign-off).
