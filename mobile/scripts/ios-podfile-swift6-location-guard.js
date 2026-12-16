'use strict';

/**
 * Injects a Podfile post_install hook that sets Swift 5 language compatibility
 * and SWIFT_STRICT_CONCURRENCY=minimal ONLY for the ExpoLocation pod.
 * Swift 6 language mode makes Sendable violations errors even with minimal checks.
 * The Xcode 26.4.1 / Swift 6.3.1 compiler is retained. This accommodates expo-location 58.x
 * which is not yet Swift-6-complete, without using @unchecked Sendable in app code
 * and without disabling concurrency checks for the rest of the workspace.
 *
 * Idempotent. Fails closed if Podfile is missing or the injection anchor is absent.
 */

const fs = require('node:fs');
const path = require('node:path');

const MARKER_BEGIN = '# BEGIN opscore-expo-location-swift6-guard';
const MARKER_END = '# END opscore-expo-location-swift6-guard';
const HOOK = `
${MARKER_BEGIN}
  # Third-party expo-location 58.x is not fully Swift-6 concurrency-clean.
  # Swift 6 compiler, Swift 5 language compatibility for this pod only.
  # This is NOT Swift 6 concurrency certification. Never change the app/other pods.
  installer.pods_project.targets.each do |target|
    next unless target.name == 'ExpoLocation'
    target.build_configurations.each do |config|
      config.build_settings['SWIFT_VERSION'] = '5.0'
      config.build_settings['SWIFT_STRICT_CONCURRENCY'] = 'minimal'
    end
  end
${MARKER_END}
`;

function applyIosPodfileLocationGuard(root = path.resolve(__dirname, '..')) {
  const podfile = path.join(root, 'ios', 'Podfile');
  if (!fs.existsSync(podfile)) {
    throw new Error('IOS_PODFILE_NOT_FOUND: expected ' + podfile + ' after expo prebuild');
  }
  let src = fs.readFileSync(podfile, 'utf8');
  if (src.includes(MARKER_BEGIN) && src.includes(MARKER_END)) {
    const beginCount = src.split(MARKER_BEGIN).length - 1;
    const endCount = src.split(MARKER_END).length - 1;
    if (beginCount !== 1 || endCount !== 1 || !src.includes(HOOK.trim())) {
      throw new Error('IOS_PODFILE_GUARD_CONTENT_MISMATCH: refusing altered or duplicate guard');
    }
    return 'already-applied';
  }
  if (src.includes(MARKER_BEGIN) || src.includes(MARKER_END)) {
    throw new Error('IOS_PODFILE_PARTIAL_GUARD: refusing to modify partially annotated Podfile');
  }
  // Prefer inserting inside existing post_install
  const postInstallMatch = src.match(/post_install\s+do\s+\|installer\|/);
  if (postInstallMatch) {
    const idx = postInstallMatch.index + postInstallMatch[0].length;
    src = src.slice(0, idx) + '\n' + HOOK + src.slice(idx);
  } else {
    // Append a dedicated post_install block
    src = src.replace(/\s*$/, '') + `\n\npost_install do |installer|\n${HOOK}\nend\n`;
  }
  fs.writeFileSync(podfile, src, 'utf8');
  if (!fs.readFileSync(podfile, 'utf8').includes("target.name == 'ExpoLocation'")) {
    throw new Error('IOS_PODFILE_GUARD_VALIDATION_FAILED');
  }
  return 'applied';
}

module.exports = { applyIosPodfileLocationGuard, MARKER_BEGIN, MARKER_END };

if (require.main === module) {
  try {
    const result = applyIosPodfileLocationGuard();
    process.stdout.write('[opscore] ios-podfile-location-guard: ' + result + '\n');
  } catch (error) {
    process.stderr.write('[opscore] ' + error.message + '\n');
    process.exitCode = 1;
  }
}
