# Container scan — before and after the team-4 hardening

Measured with the same workflow (`container-vulnerability-scan`, Trivy 0.58.1, HIGH+CRITICAL),
same target images, only the Dockerfile runtime-base stage changed (Debian upgrade plus
npm 11 replacing the bundled npm CLI).

| Image | Before (run 48795593276) | After (run 48812033507) | Change |
|---|---|---|---|
| opscore-app | 2 CRITICAL, 58 HIGH | 1 CRITICAL, 30 HIGH | −1 CRITICAL, −28 HIGH |
| opscore-backup-tools | 2 CRITICAL, 125 HIGH | 1 CRITICAL, 97 HIGH | −1 CRITICAL, −28 HIGH |

What changed:

- The CRITICAL `CVE-2026-137199` (cross-spawn inside the bundled npm) is gone from both
  images. The corresponding entry was deleted from `ops/security/container-vuln-exceptions.json`
  in this same change — an exception is removed as soon as a scan stops reporting it.
- 28 HIGH findings disappeared per image: the npm bundle group (tar, brace-expansion,
  pacote, ip-address, cross-spawn) dropped out, and part of the Debian group was fixed by
  the upgrade.

What remains:

| Finding class | app | backup-tools | Disposition |
|---|---|---|---|
| `CVE-2023-45853` zlib1g | 1 CRITICAL | 1 CRITICAL | Exception with expiry (minizip not built by the zlib1g package; Debian ships no fix). |
| Remaining HIGH | 30 | 97 | Mostly Debian base packages whose fixes are not in the current archive, plus `gzip` and `libacl1` with no fix. Re-scan on the next base-image refresh; the register and this table are the tracking mechanism. |

The job continues to fail on any CRITICAL that is not covered by a dated exception, and the
scan artifacts (`container-vuln-app.json`, `container-vuln-backup-tools.json`, raw Trivy JSON)
are uploaded per run so these numbers can be re-derived without trusting this document.
