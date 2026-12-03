'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const workflow = fs.readFileSync(path.join(root, '.github/workflows/vercel-deploy.yml'), 'utf8');
const verifier = fs.readFileSync(path.join(root, 'backend/src/release-proof.js'), 'utf8');

function sectionAfter(source, marker) {
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, 'missing workflow section: ' + marker);
  const next = source.indexOf('\n      - name:', start + marker.length);
  return source.slice(start, next === -1 ? source.length : next);
}

test('production release HMAC key is sourced from the GitHub production environment secret', () => {
  const section = sectionAfter(workflow, 'Load dedicated release HMAC key from GitHub production environment secret');
  assert.ok(section.includes('OPSC_RELEASE_PACKAGE_ATTESTATION_KEY: ${{ secrets.OPSC_RELEASE_PACKAGE_ATTESTATION_KEY }}'));
  assert.ok(section.includes('RELEASE_ATTESTATION_GITHUB_SECRET_MISSING_OR_INVALID'));
  assert.ok(section.includes("const value = String(process.env.OPSC_RELEASE_PACKAGE_ATTESTATION_KEY || '');"));
  assert.ok(section.includes('value !== value.trim()'), 'reject surrounding whitespace; never normalize key bytes');
  assert.ok(!section.includes('api.vercel.com/v1/projects/'));
  assert.ok(!section.includes('VERCEL_RELEASE_ATTESTATION_ENV_ID'));
});

test('release key loader fails closed and does not remove the production PITR evidence gate', () => {
  const section = sectionAfter(workflow, 'Load dedicated release HMAC key from GitHub production environment secret');
  assert.ok(section.includes(String.raw`if (value.length < 32 || value !== value.trim() || /[\r\n]/.test(value))`));
  assert.ok(workflow.includes('Verify collector-produced full-data PITR evidence before embed'));
});

test('release migration runbook requires a fresh coordinated key rotation and fail-closed verification', () => {
  const runbook = fs.readFileSync(path.join(root, 'docs/ops/RELEASE_ATTESTATION_KEY_MIGRATION.md'), 'utf8');
  assert.match(runbook, /readable-secret/);
  assert.match(runbook, /Generate a new 256-bit/);
  assert.match(runbook, /GitHub[\s\S]*Environment secrets/);
  assert.match(runbook, /Vercel Production environment variables/);
  assert.match(runbook, /type to \*\*sensitive\*\*/);
  assert.match(runbook, /releaseArchiveAttestation=PASS/);
  assert.match(runbook, /releaseArchiveSignature=PASS_CI_VERIFIED/);
  assert.match(runbook, /cosign verify-blob/);
  assert.match(runbook, /HMAC-authenticated receipt/);
  assert.match(runbook, /independent in-runtime cryptographic re-verification/);
  assert.match(runbook, /Legacy v1 HMAC-only evidence/);
  assert.match(runbook, /must not be reused/);
  assert.doesNotMatch(runbook, /OPSC_RELEASE_PACKAGE_ATTESTATION_KEY\s*=\s*[A-Za-z0-9_+/=-]{32,}/);
});

test('release evidence does not self-assert signature verification; runtime independently verifies HMAC', () => {
  const section = sectionAfter(workflow, 'Materialize signed package attestation for embed');
  assert.ok(!section.includes('attestationVerified: true'));
  assert.ok(!section.includes('signatureVerified: true'));
  assert.ok(!section.includes("timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(signature, 'hex'))"));
  assert.ok(verifier.includes("crypto.createHmac('sha256', keyMaterial)"));
  assert.ok(verifier.includes('crypto.timingSafeEqual(actualSignature, expectedSignature)'));
});


test('Vercel release proof requires same-run Cosign verification and preserves its bundle', () => {
  const section = sectionAfter(workflow, 'Sign and verify the exact source package with Sigstore');
  assert.ok(section.includes('cosign sign-blob --yes "$RELEASE_ARCHIVE" --bundle "$SIGNATURE_BUNDLE"'));
  assert.ok(workflow.includes("cosign-release: 'v3.1.6'"));
  assert.ok(section.includes('cosign verify-blob "$RELEASE_ARCHIVE"'));
  assert.ok(section.includes('--certificate-identity "$EXPECTED_IDENTITY"'));
  assert.ok(section.includes('--certificate-oidc-issuer "$EXPECTED_OIDC_ISSUER"'));
  assert.ok(section.includes('TAMPERED_ARCHIVE_ACCEPTED'));
  assert.ok(section.includes('UNTRUSTED_SIGNER_ACCEPTED'));
  assert.ok(section.includes('echo "verified=true" >> "$GITHUB_OUTPUT"'));

  assert.ok(workflow.includes('Preserve exact-run Sigstore bundle evidence'));
  const retained = sectionAfter(workflow, 'Preserve exact-run Sigstore bundle evidence');
  assert.ok(retained.includes('${{ runner.temp }}/opscore-source-${{ github.sha }}.zip'));
  assert.ok(retained.includes('${{ runner.temp }}/opscore-source-${{ github.sha }}.zip.sigstore.json'));
  assert.ok(workflow.includes('cp "$archive" "$RUNNER_TEMP/opscore-pr-sigstore-evidence/source.zip"'));
  assert.ok(workflow.includes('archiveSha256'));
  assert.ok(workflow.includes('bundleFile: \'source.sigstore.json\''));
  assert.ok(workflow.includes('opscore-vercel-source-signature-${{ github.run_id }}-${{ github.sha }}'));
});

test('runtime HMAC binds the CI-verified Cosign receipt and refuses an unauthenticated flag', () => {
  const section = sectionAfter(workflow, 'Materialize signed package attestation for embed');
  assert.ok(section.includes('OPSC_RELEASE_SIGSTORE_VERIFIED: ${{ steps.sigstore_attestation.outputs.verified }}'));
  assert.ok(section.includes('ARCHIVE_COSIGN_VERIFICATION_NOT_PASS'));
  assert.ok(section.includes('OPSC_RELEASE_SIGSTORE_BUNDLE_SHA256: ${{ steps.sigstore_attestation.outputs.bundle_sha256 }}'));
  assert.ok(section.includes("'opscore.release-archive-attestation.v2'"));
  assert.ok(section.includes("signatureVerified ? 'true' : 'false'"));
  assert.ok(section.includes('signatureVerificationBundleSha256'));
  assert.ok(section.includes('signatureCertificateIdentity'));
  assert.ok(section.includes('signatureOidcIssuer'));
  assert.ok(verifier.includes("'opscore.release-archive-attestation.v2'"));
  assert.ok(verifier.includes('crypto.timingSafeEqual(actualSignature, expectedSignature)'));
  assert.ok(verifier.includes("sigstore.certificateIdentity === expectedCertificateIdentity"));
  assert.ok(verifier.includes("sigstore.oidcIssuer === expectedOidcIssuer"));
});


test('same-repository pull requests run a non-production keyless Cosign sign and verify acceptance', () => {
  assert.ok(workflow.includes('release-sigstore-pr-acceptance:'));
  assert.ok(workflow.includes('id-token: write'));
  assert.ok(workflow.includes("if: github.event_name == 'pull_request' && github.event.pull_request.head.repo.full_name == github.repository"));
  assert.ok(workflow.includes('Install pinned Cosign for non-production OIDC acceptance'));
  assert.ok(workflow.includes('git archive --format=zip --output="$archive" "$GITHUB_SHA"'));
  assert.ok(workflow.includes('cosign sign-blob --yes "$archive" --bundle "$bundle"'));
  assert.ok(workflow.includes('cosign verify-blob "$archive"'));
  assert.ok(workflow.includes('PR_TAMPERED_ARCHIVE_ACCEPTED'));
  assert.ok(workflow.includes('PR_UNTRUSTED_SIGNER_ACCEPTED'));
  assert.ok(workflow.includes('productionReleasePerformed: false'));
  assert.ok(workflow.includes('opscore-pr-cosign-acceptance-${{ github.run_id }}-${{ github.sha }}'));
});
