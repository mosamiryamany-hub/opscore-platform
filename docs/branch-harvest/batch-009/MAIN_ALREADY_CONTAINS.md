# Batch 009 — Main Already Contains

| Feature ID | Branch(es) | Evidence |
|---|---|---|
| B9-F165 | 165 | `backend/test/self-hosted-backup-bundle.test.js` branch blob `c45bea8415fb6f03c2036487c9682a632612ca79` equals main blob. |
| B9-F167 | 167 | `backend/test/postgres-restore-owner-acl.test.js` branch blob `c45bea8415fb6f03c2036487c9682a632612ca79` equals main blob; main backup script contains `OPSC_BACKUP_ACL_MODE=preserve`. |
| B9-F174 | 174 | `backend/sql/postgres/087_technician_location_trail_fk_covering_indexes.sql` blob `311975b1d317588a207785becc981f5de0b9d8ae` is identical on main. |
| B9-F176 | 176 | Main `backend/src/release-proof.js` already includes `licensedTelephony` buyer residual. |
| B9-F178 | 178,180 | Main collector creates, inspects and deletes reference clone before creating recovery clone; same head SHA on both branches. |