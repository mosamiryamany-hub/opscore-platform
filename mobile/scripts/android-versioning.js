'use strict';

const ANDROID_VERSION_CODE_MAX = 2_100_000_000;
const VERSION_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function parseReleaseVersion(version) {
  const match = VERSION_RE.exec(String(version || ''));
  if (!match) throw new Error('MOBILE_VERSION_MUST_BE_STABLE_SEMVER');
  const [, majorText, minorText, patchText] = match;
  const major = Number(majorText);
  const minor = Number(minorText);
  const patch = Number(patchText);
  if (minor > 99 || patch > 9_999) throw new Error('MOBILE_VERSION_OUTSIDE_ANDROID_CODE_SCHEME');
  return { major, minor, patch };
}

function androidVersionCodeFor(version) {
  const { major, minor, patch } = parseReleaseVersion(version);
  const code = major * 1_000_000 + minor * 10_000 + patch;
  if (!Number.isSafeInteger(code) || code <= 0 || code > ANDROID_VERSION_CODE_MAX) {
    throw new Error('ANDROID_VERSION_CODE_OUT_OF_RANGE');
  }
  return code;
}

function compareReleaseVersions(left, right) {
  const a = parseReleaseVersion(left);
  const b = parseReleaseVersion(right);
  for (const key of ['major', 'minor', 'patch']) {
    if (a[key] !== b[key]) return a[key] > b[key] ? 1 : -1;
  }
  return 0;
}

module.exports = {
  ANDROID_VERSION_CODE_MAX,
  androidVersionCodeFor,
  compareReleaseVersions,
  parseReleaseVersion,
};
