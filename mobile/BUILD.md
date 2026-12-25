# OpsCore Mobile — buyer build handoff

This folder contains the Android/iOS Expo + React Native source. It is source code, not signed store artifacts. Build and sign it in the buyer's own Expo/EAS and Apple/Google accounts.

## Source and compatibility

- App version: `0.1.17`
- Android version code: `10017`
- Declared backend contract target: `0.11.62`
- Expo SDK: `^58.1.3`
- React Native: `0.88.1`
- Production API origin: set `EXPO_PUBLIC_API_BASE_URL` to the buyer's HTTPS backend origin before creating a build. Do not use localhost or plain HTTP for production.

## Install and source verification

From this directory:

```sh
npm ci
npm run verify
```

The verify script runs the repository's mobile static/unit checks and dependency gate. A passing result is not a substitute for native builds, physical-device acceptance or store review.

## EAS production builds

Prerequisites: Node.js version supported by the Expo SDK, an Expo account with EAS Build access, and buyer-controlled Apple Developer / Google Play accounts and signing credentials.

```sh
npx eas-cli login
npx eas-cli build:configure
npx eas-cli build --platform android --profile production
npx eas-cli build --platform ios --profile production
```

The checked-in `eas.json` production profile requests an Android App Bundle (AAB) and an iOS Release build. EAS will prompt to configure or use signing credentials. Keep credentials in the buyer's Expo/Apple/Google accounts; never commit signing keys, provisioning profiles, certificates, service-account JSON or tokens into this repository.

To build both platforms in one EAS submission:

```sh
npx eas-cli build --platform all --profile production
```

The `preview` profile is configured for internal distribution. Confirm the exact Android artifact type and iOS distribution settings in the EAS build details before sharing an internal build; do not label it a store release.

## Local native builds

Local native builds require platform toolchains and generated native projects:

- Android: Android Studio / Android SDK, JDK compatible with the Expo SDK, and a configured Android device or emulator.
- iOS: macOS, Xcode, CocoaPods and an Apple signing setup. iOS builds cannot be produced on a Windows/Linux host using the local Xcode toolchain.

Typical local commands after installing platform tooling:

```sh
npx expo run:android
npx expo run:ios
```

These commands run development builds; they do not by themselves produce a signed store-ready AAB/IPA.

## Release acceptance checklist

Before handing a build to a customer or store:

1. Confirm the Git commit used for the build equals the approved delivery branch SHA.
2. Confirm `EXPO_PUBLIC_API_BASE_URL` points to the buyer's HTTPS backend.
3. Run `npm ci` and `npm run verify` from this directory.
4. Complete EAS Android and iOS production builds and retain their build IDs and artifact checksums.
5. Verify Android install/upgrade and iOS TestFlight installation on real devices.
6. Exercise login, tenant selection, field check-in, camera/QR, secure storage/biometrics, offline queue and synchronization against a buyer test tenant.
7. Confirm app version/build numbers, privacy disclosures, store metadata and signing ownership.
8. Keep EAS build logs, signing assets and store credentials outside the source package.

## Current evidence boundary

The delivery repository contains the source, lockfile, app config, EAS profiles and build scripts. The existence of these files does not claim that a signed APK/AAB/IPA has been built or installed. No physical-device test, buyer-account signing, store submission or store approval is certified by this document.
