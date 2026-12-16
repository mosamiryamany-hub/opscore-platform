# Android Release Acceptance

Status: **OWNER_REQUIRED / DEVICE_REQUIRED**. No signed artefact exists.

## Measured absence of signing material

| Input | Measurement |
|---|---|
| Android keystore (`*.jks`, `*.keystore`) in the workspace | **0 files** |
| Google Play service-account JSON (`play*.json`) | **0 files** |
| Google Cloud application credentials (`~/.config/gcloud`) | **absent** |

Repository Actions secrets contain no Android or Play signing secrets (`gh api repos/.../actions/secrets` lists DATABASE_URL, VERCEL_TOKEN, B2 and PostgreSQL acceptance secrets only).

## Consequence

- APK/AAB cannot be signed with a commercial keystore: signing requires the owner's keystore and its passwords.
- Google Play Internal Testing upload requires a Play service account with release permissions.
- Real-device verification (install, login, QR/barcode, camera, location, files, offline/retry/sync, notifications, low-end performance, upgrade from a previous version) requires a physical device.

None of the above can be produced by automation in this environment. No APK, AAB, signature or store listing is claimed.
