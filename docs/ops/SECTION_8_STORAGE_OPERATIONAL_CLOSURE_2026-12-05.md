# Section 8 — Storage & Attachments operational closure

**Base main:** `d29ff1a80fe57ad5ce5f5ad223ad03f50fc57ec9`

## Prior work (not re-done)
- PR #703 static contract tests
- evidence_upload_resilience tests
- self-hosted-backup-bundle / offhost S3 adapter
- TLS verify-full on compose

## This pass
- Cross-tenant isolation operational test
- Multipart gap + resume complete
- Integrity read path
- Legal hold + purge
- PE/ELF malware *signature* gate (not full AV)
- Ledger rows 132–143 aligned to CLOSED

## EXTERNAL
- Live third-party S3 account qualification (142)
- Full antivirus engine beyond magic-byte gate (143)
