# OpsCore Demo Runbook

## Purpose and safety

This runbook describes the customer-delivery boundary for a local demonstration. A local demo is not evidence of a hosted Production deployment, managed-database certification, disaster-recovery qualification, or mobile-store release.

Never commit passwords, API tokens, signing material, database URLs, or customer data to this repository. Supply any required owner password through the documented environment variable for the selected bootstrap command. Do not print secrets in terminal output or CI logs.

## Start from the delivered package

1. Extract the customer ZIP into a new, empty directory.
2. Read the shipped installation and environment-template documentation before installing dependencies.
3. Use the Node.js version range declared by the delivered backend/package.json.
4. Install dependencies from the lockfiles using the documented clean-install commands.
5. Configure a disposable local environment using the shipped example environment file. Keep real customer and Production credentials out of this environment.
6. Follow the delivered bootstrap instructions to create a local owner account, then start the backend using the documented command.
7. Open the local operations console and customer portal using the URLs printed by the running application.

If a required command, environment variable, or document is absent from the package, stop and report the missing contract; do not infer credentials or substitute Production values.

## Authentication boundary

The delivered server is intended to use email and password authentication only. Email OTP and third-party OAuth/OIDC/SSO login are disabled. Resend integrations used for independent notification purposes are separate from login and must not be repurposed to issue login codes.

Use a unique, disposable password for local demonstrations. Never reuse a Production owner password.

## Evidence boundary

A successful local startup or local test does not establish:
- a successful deployment on the buyer's infrastructure;
- live Production health or release provenance;
- a real Neon Production PITR restore;
- a Backblaze B2 remote restore;
- signed Android or iOS release artifacts or physical-device acceptance.

Those claims require their own environment-specific, timestamped evidence and must be reported separately.

## Mobile source

Android and iOS source may be present in the delivery package. Building, signing, testing on physical devices, and publishing to app stores require the buyer's own build environment, signing credentials, devices, and store accounts. This runbook does not claim that those activities have been completed.
