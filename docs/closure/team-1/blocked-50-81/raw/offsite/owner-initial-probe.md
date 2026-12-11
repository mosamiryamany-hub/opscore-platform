# B2 off-site round-trip evidence — item 68 (team 1)

- Date (UTC): 2026-12-11
- Account: 70d98d375c96 (Backblaze B2)
- Bucket: opscore-backup-70d98d375c96 (id 5700bdd9885d3367a52c0916), allPrivate
- Key: 00570d98d375c960000000001 — 29 capabilities, restricted to file names starting with "Ops"
- Client: b2sdk 2.13.6 (Python 3.12), production API endpoint https://api005.backblazeb2.com
- Object uploaded: Ops-team1-acceptance/probe-20261211T190904Z.txt (90 bytes, text/plain)
- Upload: fileId 4_z5700bdd9885d3367a52c0916_f11673022bc4be922_d20261211_m190905_c005_v0501053_t0029_u01797016145183
- SHA-256 before upload: c0a08443b5d8dfad436ba0061ecb21f353bbe0ea8516efc1e640f6a57f6f726d
- SHA-256 after download: c0a08443b5d8dfad436ba0061ecb21f353bbe0ea8516efc1e640f6a57f6f726d
- Result: MATCH (remote retrieval verified, not a mock)
- Node block: SSE-B2 (AES256) shown by the API for the object.
- Reproduce: python3 with b2sdk 2.13.6; authorize_account("production", keyId, applicationKey); bucket opscore-backup-70d98d375c96; upload_bytes(payload, "Ops-team1-acceptance/probe-<stamp>.txt"); download_file_by_name(...).save_to(path); compare sha256.
- Note: object names MUST start with "Ops" for this key; a probe named team1-acceptance-probe/... is refused 401 by capability restriction.
- Open finding for item 69: neither bucket has File Lock (object lock) enabled — no WORM possible without enabling it; recorded as a real limitation, not a claimed PASS.
