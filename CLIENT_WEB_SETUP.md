# OpsCore Web — customer setup notes

## Important deployment status
This document describes the current source requirements; it is not a production-readiness certificate. The repository's current environment template explicitly limits SQLite to local development/evaluation and states that provider-neutral self-hosted Production is not yet qualified. Do not use SQLite for a production customer deployment.

## Runtime requirements
- Node.js 22.23.4 (within the repository's declared Node 22 engine range)
- npm compatible with the selected Node.js release
- Customer-owned PostgreSQL for any production deployment
- Customer-owned hosting account and domain
- Customer-provisioned identity, email/OTP, mapping, payment, AI or other provider accounts only for features the customer chooses to enable

## Local evaluation only
1. Obtain the separately approved, filtered Web source package.
2. Review `backend/.env.example`; create a local `.env` from the template and use only test/local values.
3. Install root dependencies with `npm ci`.
4. Install backend dependencies with `npm ci --prefix backend`.
5. Start the local backend using the documented development command in `backend/package.json`.
6. Do not expose this local evaluation setup to the public internet or load production/customer personal data into it.

## Production customer deployment prerequisites
Before a production deployment can be supported, the buyer-specific edition must be qualified for:
- PostgreSQL schema and migration installation on a new customer-owned database;
- TLS certificate verification and least-privilege database credentials;
- customer-specific tenant/owner bootstrap and authentication configuration;
- all required runtime environment variables and provider integrations;
- background workers, scheduled tasks, storage, email delivery and backups where enabled;
- production build, health checks, security headers, tenant-isolation acceptance and recovery tests.

The buyer must create and control all credentials in their own hosting/provider consoles. Never send secrets by email or chat, and never reuse the seller's Production credentials, database, tenant data or provider accounts.

## Commercial and support boundary
The source package is subject to a separate written license/transfer agreement. Repository visibility or source delivery alone does not grant rights beyond that agreement. Confirm permitted use, modification, redistribution, deployment count, support period and ownership transfer in the signed commercial documents.

## Current handoff gate
The Web-only filtered package, secret scan, license review, clean-room test and final ZIP are not yet complete. Do not treat this repository branch or its GitHub-generated source archive as the approved customer handoff.
