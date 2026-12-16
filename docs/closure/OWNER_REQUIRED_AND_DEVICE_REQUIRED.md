# Owner-Required and Device-Required Gates

These cannot be satisfied by automation. Each line names the exact missing input.

## OWNER_REQUIRED

| # | Gate | Missing input |
|---|---|---|
| 1 | Apply migrations 088–093 to Production | A verified Production 087-state dump or Neon Production connection string, plus recorded authorisation for a Production schema change, plus a tested rollback |
| 2 | Deploy main `26f19b68` to Production | Production deployment approval through the protected environment; without it the only remaining path is a bridge, which the execution order forbids using to bypass approval |
| 3 | Bind `/api/verify/release` to the approved SHA | A behavioural probe run on the current deployment id, then the evidence file committed — changing the id by hand would be falsification |
| 4 | Android signing | Commercial keystore (.jks) + key alias + store/key passwords |
| 5 | Google Play upload | Play Console service-account JSON with release permissions |
| 6 | iOS signing | Apple Distribution certificate, provisioning profile, Apple Developer team id |
| 7 | TestFlight / App Store | App Store Connect API key |
| 8 | Neon API access | A working token — `GET /api/v2/projects` returned `HTTP 400` on the token available here (not re-measured this round: unconfirmed) |
| 9 | Credential rotation | All secrets pasted into chat must be rotated: GitHub, Vercel, Neon, B2 (that key holds deleteBuckets/writeKeys/bypassGovernance), Resend |

## DEVICE_REQUIRED

| # | Gate | Missing input |
|---|---|---|
| 1 | Android install/login/QR/camera/location/offline-sync on hardware | A physical Android device |
| 2 | Android upgrade-from-previous-version and low-end performance | Two physical devices, one low-spec |
| 3 | iOS install/login/permissions/camera/location on hardware | A physical iPhone plus a signed build |
| 4 | Network-loss and reconnection behaviour on both platforms | Devices with controllable connectivity |
