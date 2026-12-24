# OpsCore Web client source delivery

Reference source: `main` at `5af433410e93f4b7cfd731f08532fd00c2c39111` (2026-12-24).

This is a dedicated delivery branch. The intended handoff includes only the Web runtime and required backend/database runtime assets. Mobile, tests, CI workflows, operational evidence, owner account data, and credentials must be excluded.

Runtime baseline: Node.js 22.23.4. Customer deployment requires customer-owned PostgreSQL and customer-provisioned environment variables and third-party service credentials.

IMPORTANT: this branch currently still points at the full source tree. A filtered export, content-level secret scan, clean-room install, and final ZIP have NOT been completed. Do not distribute this branch archive as a sanitized customer package yet.
