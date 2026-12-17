# Android Release Acceptance

Status: **OPEN — OWNER_REQUIRED / DEVICE_REQUIRED**.

## What is proven
- The Android release workflow has a separate candidate-validation path. A candidate/test-certificate build is not a commercial signed APK/AAB.
- The native source and permission/accessibility/offline source contracts have passed in the current mobile acceptance workflow.
- The Section 7 mobile contract acceptance has passed on the latest measured candidate workflow.

## What is not accepted
- No commercial keystore, alias, or passwords have been supplied to the protected release environment.
- No Google Play service-account credential with release permission has been supplied.
- No commercial signed APK/AAB and no Play Store upload are evidenced.
- No physical-device install/upgrade, camera, location, barcode, offline interruption, notification, or low-end performance run is evidenced.

## Closure criteria
1. Owner supplies the existing commercial keystore and signing settings through GitHub Actions secrets, never in chat.
2. Owner supplies a Play Console service account and grants release permission.
3. Run the protected commercial release workflow and verify the signing certificate fingerprint and resulting artifact.
4. Install and upgrade on a physical Android device; attach logs for authentication, QR/barcode, camera/location permission, weak-network and offline-sync acceptance.

A preview APK or ephemeral test certificate must never be represented as a commercial signed release.
