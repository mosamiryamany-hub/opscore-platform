'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { androidVersionCodeFor } = require('./android-versioning');

const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
const artifactDir = process.argv[2];
const outputPath = process.argv[3];
if (!artifactDir || !outputPath) throw new Error('ARTIFACT_DIR_AND_OUTPUT_PATH_REQUIRED');

const artifactPaths = {
  apk: path.join(artifactDir, 'app-release.apk'),
  aab: path.join(artifactDir, 'app-release.aab'),
};
function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}
const artifacts = {};
for (const [kind, file] of Object.entries(artifactPaths)) {
  if (!fs.existsSync(file)) throw new Error(`ANDROID_ARTIFACT_MISSING:${kind}`);
  artifacts[kind] = { file: path.basename(file), sha256: sha256(file), bytes: fs.statSync(file).size };
}
const versionCode = app.android?.versionCode;
if (app.version !== pkg.version || versionCode !== androidVersionCodeFor(pkg.version)) {
  throw new Error('ANDROID_RELEASE_VERSION_DRIFT');
}

const metadata = {
  schemaVersion: 'opscore.android-commercial-build.v1',
  candidateStatus: 'SIGNED_ARTIFACT_NOT_DEVICE_QUALIFIED',
  packageName: app.android.package,
  version: pkg.version,
  androidVersionCode: versionCode,
  gitSha: process.env.GITHUB_SHA || 'UNSET',
  gitRef: process.env.GITHUB_REF || 'UNSET',
  workflowRunId: process.env.GITHUB_RUN_ID || 'UNSET',
  workflowRunAttempt: process.env.GITHUB_RUN_ATTEMPT || 'UNSET',
  nodeVersion: process.version,
  dependencyLockSha256: sha256(path.join(root, 'package-lock.json')),
  signerCertificateSha256: process.env.ANDROID_RELEASE_CERT_SHA256_NORMALIZED || 'UNSET',
  artifacts,
};
fs.writeFileSync(outputPath, `${JSON.stringify(metadata, null, 2)}\n`, { mode: 0o600 });
console.log(JSON.stringify({
  schemaVersion: metadata.schemaVersion,
  candidateStatus: metadata.candidateStatus,
  gitSha: metadata.gitSha,
  version: metadata.version,
  androidVersionCode: metadata.androidVersionCode,
  artifacts: metadata.artifacts,
  signerCertificateSha256: metadata.signerCertificateSha256,
}, null, 2));
