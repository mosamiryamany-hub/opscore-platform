# 02 — Reproducible mobile build evidence

Tool: `mobile/scripts/reproducible-bundle.mjs` (no dependencies, deterministic output).
Machine-readable result: `reproducible-build-evidence.json` in this directory.
CI: `OpsCore Team 3 mobile and deployment acceptance` → `reproducible-build` job.

## Claim

Given the committed `package.json` and `package-lock.json` and the same source tree, a clean install
produces the same dependency tree, and the JavaScript and asset exports for Android, iOS and web are
byte-identical between two independent, cache-cleared runs.

This is a *build-input and bundle* claim. It is not a signing claim and not an artifact claim.

## Measured on 2026-12-11 (main `8ccfabf` + this branch)

Build inputs: 72 files, manifest digest `f02e5de1ec641146588f1e8ca34878d29b1ab24e5489c5e9b4fb28f7c04cd15d`,
`package-lock.json` SHA-256 `91c24876e6765fac3ebe94f16493509dc01945eb6dbb1d15b55bdfbe1541e322`.

| Check | Result |
| --- | --- |
| Two clean `npm ci` installs compared file by file | **identical** — 25 078 files, digest `4e7148045c71c096b4b978a748222222e61b317ded9dc1c9d2a47d6e180b3383` on both |
| `expo export --platform android --no-bytecode`, two runs | **identical** — 6 files, digest `173c57ed1fc27f9ec0f914a0ea7b2d20e8ff586757adb5f8d774cd89a4fefcfc` |
| `expo export --platform ios --no-bytecode`, two runs | **identical** — 6 files, digest `048273fb9132882b64e78924b531fd13a6c34b1d8bab5492b55acee2749c5ab3` |
| `expo export --platform web --no-bytecode`, two runs | **identical** — 7 files, digest `ea75eac0fca004981c8495340412febe7638af7faf7230382c8b44aaae3b7176` |
| Default export (Hermes bytecode) android, two runs | **not byte-identical** — one changed file, same size 2 043 986 bytes |

## The bytecode boundary, stated as a finding

The Hermes `.hbc` image produced by two independent runs of the identical source is not byte-equal
even though the JS bundle it was compiled from is. Sizes match; bytes differ. Therefore:

- reproducible-byte verification is valid for the **JavaScript and asset** exports;
- a buyer-side byte comparison of a `.hbc` image cannot be used as a tamper test;
- the integrity anchor for a signed release remains the archive digest plus the attestation and
  signature on that archive (`opscore-secure-release.yml`), not the bytecode image.

The workflow records this boundary in `bytecode-boundary.json` and does not fail on it, so the
limitation is visible in every run instead of being hidden by a passing job.

## What is still not evidenced (and why)

| Missing | Why it is not claimed |
| --- | --- |
| Signed Android APK/AAB | Requires the owner-held upload key and keystore; `mobile/gradle/android-commercial-signing.init.gradle` is the wiring, not the credential. Item 126. |
| Signed iOS IPA | Requires the owner's Apple certificate, team ID and provisioning profile. Item 128. |
| Store build and store approval | Requires an EAS/owner account and store console access. |
| Install and upgrade on a real device | Requires a device or emulator with the signed artifact. Items 127, 130. |
| Byte-identical `.hbc` | Not true today; documented above rather than assumed. |

`mobile/docs/REPRODUCIBLE_BUILDS.md` already stated that a lockfile's presence is not proof of
reproducibility. This evidence is the executable proof that replaces that statement for the build
inputs and the JS/asset bundles.
