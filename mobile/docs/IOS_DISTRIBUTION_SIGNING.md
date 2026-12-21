# OpsCore iOS commercial distribution signing

## Scope and truth boundary

`.github/workflows/mobile-ios-commercial-release.yml` is a manually invoked, owner-gated release path. It does not run on pull requests or ordinary pushes, does not submit to App Store Connect, and does not claim App Store approval. The existing `mobile-ios-archive-validation.yml` remains the unsigned native-source/archive gate.

A commercial IPA is emitted only when all of the following are true:

1. The selected ref is an `opscore-mobile-v*` tag whose commit is an ancestor of `main`.
2. The workflow input `run_mode` is `signed-ipa`.
3. The caller enters exactly `I_AUTHORIZE_IOS_DISTRIBUTION_SIGNING`.
4. The protected GitHub Environment `ios-distribution` approves the run.
5. Valid owner-provided signing inputs exist and match the app bundle/team.

## Protected environment inputs

Before adding secrets, the owner must pre-create the `ios-distribution` Environment and configure required reviewers/protection rules. Then add these as Environment secrets, never as repository-wide plaintext values:

- `IOS_DISTRIBUTION_CERTIFICATE_P12_BASE64`: base64-encoded Apple Distribution .p12.
- `IOS_DISTRIBUTION_CERTIFICATE_PASSWORD`: password for that .p12.
- `IOS_DISTRIBUTION_PROFILE_BASE64`: base64-encoded App Store distribution provisioning profile.
- `IOS_TEAM_ID`: the 10-character Apple Developer Team ID.

The workflow verifies profile team, bundle identifier `com.opscore.mobile`, expiration, distribution entitlement, code signature, embedded profile and IPA SHA-256. It imports the private key into a temporary macOS keychain and removes the keychain/profile at job end.

## Run

GitHub Actions → **OpsCore iOS Commercial Distribution IPA** → Run workflow:

- Select an existing release tag such as `opscore-mobile-v0.1.17` only if it points to a commit on main.
- Set `run_mode = signed-ipa`.
- Enter the exact confirmation token above.
- Approve the `ios-distribution` environment.

The output is a 30-day artifact containing `OpsCore.ipa`, `build-metadata.json` and `SHA256SUMS`. Upload/submission to App Store Connect is deliberately not performed.

## Acceptance boundary

A successful job proves a signed IPA was produced and cryptographically checked. It does not prove physical-device install/upgrade, TestFlight processing, App Store review, buyer acceptance, or actual distribution. Those remain separate ledger evidence requirements.
