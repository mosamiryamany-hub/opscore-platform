# Backup Encryption Key Custody (Section 4 / Item 75)

**Status:** Operational assignment required — not automated closure.

## Rules (enforced in product code)

- The encryption key is supplied only via environment/secret (`OPSC_BACKUP_ENCRYPTION_KEY` or equivalent).
- The key must never be written beside ciphertext archives.
- Rotation is supported: archives encrypted under key K1 remain decryptable with K1 after K2 is active; wrong-key decrypt fails closed.

## Roles the buyer/operator must assign

| Role | Responsibility |
|------|----------------|
| Key owner | Names the person/system of record for the current key material |
| Emergency unlock | Dual-control or sealed recovery path if the primary owner is unavailable |
| Rotation operator | Executes rotation, verifies decrypt of a recent archive, retires K1 on schedule |

## Evidence boundary

Passing CI decrypt/rotate tests proves **mechanism** only. **Custody** is an organizational control outside the repository.
