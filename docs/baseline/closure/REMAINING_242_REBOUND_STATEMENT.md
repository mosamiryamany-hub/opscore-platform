# بيان البنود المتبقية بعد إعادة الربط — 242

- الرأس المرجعي: `1e39edc00411b932975e737a6e41ce6205475ca7`
- السجل القديم كان عند: `593e6a175d7eaa8b3a5097099e1d771c85049231`
- تاريخ التوليد: 2026-12-06T11:45:55.969Z
- إجمالي البنود: 242 · مغلق بدليل: 93 · متبقٍ: 149

## حملة النظافة على الفروع

- فُحص 260 فرعًا بالمقارنة مع main: 33 مدمج، 148 بفرق كود، 72 توثيق، 6 اختبارات، 1 بلا ملفات.
- حُذف 33 فرعًا محتواها مدمج فعليًا في main (ahead=0).
- حُذف 3 فروع إضافية بعد إثبات تطابق ملفاتها حرفيًا مع main.
- العدد الحالي للفروع: 226.
- فتح PR #750 لنقل الملفات الجديدة الوحيدة غير الموجودة على main (3 ملفات أمنية).
- لم يُحذف أي فرع يحمل كودًا غير مدمج، لأن الحذف يفقد النسخة الوحيدة منه.

## المتبقي بحسب القسم

### القسم 2 — 21 بندًا

| البند | الحالة | الوصف |
|---|---|---|
| 13 | PARTIAL | Tenant A/B isolation all paths |
| 14 | OPEN | Pool poisoning test |
| 15 | OPEN | Crash mid bind test |
| 16 | PARTIAL | releaseTenantClient RESET ALL proven |
| 17 | PARTIAL | Remove dangerous set_config session paths |
| 19 | PARTIAL | Audit pool.query/connect bypass ALS |
| 20 | PARTIAL | Invalid/expired/forged context tests |
| 21 | PARTIAL | FORCE RLS all sensitive tables |
| 22 | PARTIAL | Role privilege review runtime/worker/migrator |
| 24 | PARTIAL | Pin search_path all DEFINER |
| 25 | PARTIAL | A7 fail CI if unpinned |
| 26 | OPEN | EXECUTE/PUBLIC/CREATE privileges review |
| 27 | PARTIAL | SQLi/IDOR/mass-assignment/priv-esc review |
| 28 | PARTIAL | CSRF/XSS/session/cookie/CORS/auth review |
| 29 | OPEN | HMAC rotation/key id lifecycle |
| 30 | OPEN | Vercel sensitive HMAC publish |
| 31 | OPEN | Signing/backup keys not in logs/API |
| 32 | OPEN | No secret leak in errors/artifacts |
| 33 | OPEN | GHA OIDC/permissions/env protection |
| 34 | OPEN | Least-privilege cannot read secrets |
| 35 | OPEN | Admin entrypoints RBAC audit trail |

### القسم 4 — 30 بندًا

| البند | الحالة | الوصف |
|---|---|---|
| 50 | BLOCKED | Genspark d71b1235 backup patch review |
| 51 | BLOCKED | Resolve #497 overlap |
| 52 | BLOCKED | Reject empty plaintext/ciphertext |
| 53 | BLOCKED | pg_dump success without valid file |
| 54 | BLOCKED | Empty DB valid archive |
| 55 | BLOCKED | Decrypt pre-change archive |
| 56 | BLOCKED | Wrong key/tamper/truncate/corrupt |
| 57 | BLOCKED | No orphan temp files |
| 58 | BLOCKED | 0600/0700 permissions |
| 59 | BLOCKED | Encrypt DB+attachments unified snapshot |
| 60 | BLOCKED | Bind DB and attachment snapshot IDs |
| 61 | BLOCKED | Atomic restore protocol |
| 62 | BLOCKED | Attachment swap failure rollback |
| 63 | BLOCKED | DB swap failure before attachments |
| 64 | BLOCKED | Host/power interrupt during restore |
| 65 | BLOCKED | Concurrent writes during backup |
| 66 | BLOCKED | Retain prior snapshot until verified |
| 67 | BLOCKED | Post-restore integrity hashes |
| 70 | BLOCKED | Retention schedule |
| 71 | BLOCKED | Automated backup schedule+alerts |
| 72 | BLOCKED | WAL/PITR or equivalent |
| 73 | BLOCKED | PITR to point in time |
| 74 | BLOCKED | Separate encryption keys from data |
| 75 | BLOCKED | Key custody/escrow |
| 76 | BLOCKED | Key rotation keeps old archives |
| 77 | BLOCKED | Full recovery drill isolated env |
| 78 | BLOCKED | Measure RPO/RTO |
| 79 | BLOCKED | Disk full/network/cert during backup |
| 80 | BLOCKED | Restore app+business ops together |
| 81 | BLOCKED | Document restore evidence |

### القسم 5 — 19 بندًا

| البند | الحالة | الوصف |
|---|---|---|
| 82 | BLOCKED | Clean machine install |
| 83 | BLOCKED | install.sh to health on real host |
| 84 | BLOCKED | Host reboot persistence |
| 85 | BLOCKED | Recreate app container keep files |
| 86 | BLOCKED | Recreate DB container supported procedure |
| 87 | BLOCKED | Network isolation no public PG |
| 88 | BLOCKED | Internal TLS cert chain |
| 89 | BLOCKED | Disk full/DNS/network/DB down |
| 90 | BLOCKED | Health checks restart policies |
| 91 | BLOCKED | CPU/mem/disk/conn limits |
| 92 | BLOCKED | Pooling + RLS + txn context |
| 93 | BLOCKED | Resource limits log rotation |
| 94 | BLOCKED | No mandatory Neon/Vercel for self-hosted |
| 95 | BLOCKED | Separate hosted vs buyer self-hosted |
| 96 | BLOCKED | Config validation before start |
| 97 | BLOCKED | Image upgrade/rollback |
| 98 | BLOCKED | Image digests pin to commit |
| 99 | BLOCKED | Run after non-critical external outage |
| 100 | BLOCKED | Portability matrix between hosts |

### القسم 6 — 1 بندًا

| البند | الحالة | الوصف |
|---|---|---|
| 111 | PARTIAL | Coords not leaked beyond authz |

### القسم 7 — 13 بندًا

| البند | الحالة | الوصف |
|---|---|---|
| 116 | PARTIAL | Offline queue replay conflicts |
| 117 | PARTIAL | Idempotency on resend |
| 118 | BLOCKED | Two devices two tenants sync |
| 119 | BLOCKED | Network loss mid-send |
| 120 | PARTIAL | Session expiry with offline queue |
| 122 | PARTIAL | Offline write limits product decision |
| 124 | PARTIAL | No cross-tenant cache bleed |
| 125 | BLOCKED | A11y keyboard screen readers |
| 126 | BLOCKED | Android signed release artifact |
| 127 | BLOCKED | Android install upgrade real device |
| 128 | BLOCKED | iOS signing plan real device |
| 129 | BLOCKED | Camera/location/storage permissions |
| 130 | BLOCKED | Slow device weak network |

### القسم 9 — 16 بندًا

| البند | الحالة | الوصف |
|---|---|---|
| 144 | OPEN | Rebuild webhook PR family on fresh base |
| 145 | OPEN | Idempotency-Key all send paths |
| 146 | OPEN | Transactional outbox |
| 147 | OPEN | Message+audit single txn |
| 148 | OPEN | Worker crash lease concurrent delivery |
| 149 | OPEN | Backoff jitter max attempts |
| 150 | OPEN | DLQ admin replay redrive |
| 151 | OPEN | Admin-only replay authz |
| 152 | OPEN | Tenant ownership before replay |
| 153 | OPEN | No duplicate on DLQ redrive |
| 154 | PARTIAL | SSRF DNS rebinding IPv6 redirects |
| 155 | PARTIAL | DNS pinning no metadata |
| 156 | OPEN | Egress policy internet services |
| 157 | OPEN | Webhook sig timestamp anti-replay |
| 158 | OPEN | External destination failures |
| 159 | OPEN | Telegram only after webhook foundation |

### القسم 10 — 12 بندًا

| البند | الحالة | الوصف |
|---|---|---|
| 160 | OPEN | Review #497 branding API mobile origin |
| 161 | OPEN | Complete white-label assets |
| 162 | OPEN | No branding bleed |
| 163 | OPEN | Domains certs multi-tenant |
| 164 | OPEN | QR mobile setup per customer |
| 165 | OPEN | Demo sandbox isolated |
| 166 | OPEN | Tenant A/B isolation demo |
| 167 | OPEN | Realistic reseedable data |
| 168 | OPEN | Wipe/seed demo only |
| 169 | OPEN | No global wipe to prod data |
| 170 | OPEN | Isolate users roles files maps notify |
| 171 | OPEN | Document onboard/offboard tenant |

### القسم 11 — 2 بندًا

| البند | الحالة | الوصف |
|---|---|---|
| 179 | BLOCKED | Alerts to real channel |
| 189 | PARTIAL | Ops security business dashboards |

### القسم 12 — 15 بندًا

| البند | الحالة | الوصف |
|---|---|---|
| 190 | OPEN | Regenerate final CycloneDX SBOM |
| 191 | OPEN | License NOTICE attributions |
| 192 | OPEN | SBOM != legal clearance |
| 193 | OPEN | Components without license expression |
| 194 | OPEN | Commercial license review maps fonts |
| 195 | OPEN | Dep + container vuln scan |
| 196 | PARTIAL | CodeQL secret SAST DAST |
| 197 | OPEN | Signed artifacts provenance |
| 198 | OPEN | Review #559 attestation key |
| 199 | OPEN | Commit→build→artifact→deploy chain |
| 200 | OPEN | Fresh release manifest |
| 201 | OPEN | Reproducible/verifiable builds |
| 202 | OPEN | Download package verify signatures |
| 203 | OPEN | Release support policy |
| 204 | PARTIAL | Remove unproven certified claims |

### القسم 13 — 2 بندًا

| البند | الحالة | الوصف |
|---|---|---|
| 205 | BLOCKED | Neon preview acceptance final commit |
| 206 | BLOCKED | Neon PITR if in hosted scope |

### القسم 14 — 18 بندًا

| البند | الحالة | الوصف |
|---|---|---|
| 220 | OPEN | Full backend tests |
| 221 | OPEN | Full mobile/PWA tests |
| 222 | BLOCKED | GIS tests real PostGIS |
| 223 | BLOCKED | Self-hosted fresh install acceptance |
| 224 | BLOCKED | Docker recreation persistence |
| 225 | BLOCKED | Backup restore fault injection |
| 226 | BLOCKED | Tenant isolation adversarial suite |
| 227 | OPEN | Security regression CodeQL deps |
| 228 | OPEN | All required checks final candidate |
| 229 | OPEN | No hide failures via skip |
| 230 | OPEN | Re-run tests after overlapping fixes |
| 231 | PARTIAL | Independent security code review |
| 232 | BLOCKED | Buyer env acceptance |
| 233 | PARTIAL | Customer-perspective install upgrade restore |
| 234 | PARTIAL | Core business flows E2E |
| 235 | BLOCKED | Hardware min/recommended measured |
| 241 | PARTIAL | Package received == tested package |
| 242 | BLOCKED | Final independent review not CI-only |

## معيار الإغلاق

لا يُغلق أي بند بوجود واجهة أو migration. الإغلاق يتطلب مرجعًا قابلًا للتحقق: commit أو اختبار أو دليل تشغيل مربوط بالرأس الحالي.
