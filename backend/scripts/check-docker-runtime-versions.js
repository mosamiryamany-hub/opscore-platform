#!/usr/bin/env node
'use strict';

const { execFileSync } = require('node:child_process');

function parseVersion(value) {
  const match = /^(?:v)?(\\d+)\\.(\\d+)\\.(\\d+)(?:[-+][0-9A-Za-z.-]+)?$/.exec(String(value || '').trim());
  return match ? match.slice(1).map(Number) : null;
}

function isAtLeast(version, minimum) {
  const parsed = parseVersion(version);
  return Boolean(parsed && (
    parsed[0] > minimum[0] ||
    (parsed[0] === minimum[0] && (
      parsed[1] > minimum[1] ||
      (parsed[1] === minimum[1] && parsed[2] >= minimum[2])
    ))
  ));
}

function evaluateDockerRuntimeVersions(engineVersion, composeVersion) {
  const engineParsed = parseVersion(engineVersion);
  const composeParsed = parseVersion(composeVersion);
  const checks = {
    dockerEngine: {
      detected: String(engineVersion || '').trim() || null,
      minimum: '24.0.0',
      pass: isAtLeast(engineVersion, [24, 0, 0])
    },
    dockerCompose: {
      detected: String(composeVersion || '').trim() || null,
      minimum: '2.0.0',
      pass: isAtLeast(composeVersion, [2, 0, 0])
    }
  };
  return {
    schemaVersion: 'opscore.docker-runtime-version-gate.v1',
    status: checks.dockerEngine.pass && checks.dockerCompose.pass ? 'PASS' : 'FAIL',
    engineParsed: Boolean(engineParsed),
    composeParsed: Boolean(composeParsed),
    checks
  };
}

function readVersion(args, code) {
  try {
    return execFileSync('docker', args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 10000
    }).trim();
  } catch {
    throw new Error(code);
  }
}

function main() {
  const engineVersion = readVersion(['version', '--format', '{{.Server.Version}}'], 'DOCKER_ENGINE_VERSION_UNAVAILABLE');
  const composeVersion = readVersion(['compose', 'version', '--short'], 'DOCKER_COMPOSE_VERSION_UNAVAILABLE');
  const result = evaluateDockerRuntimeVersions(engineVersion, composeVersion);
  process.stdout.write(JSON.stringify(result, null, 2) + '\\n');
  if (result.status !== 'PASS') {
    process.stderr.write('DOCKER_RUNTIME_VERSION_UNSUPPORTED: Docker Engine >=24.0.0 and Docker Compose >=2.0.0 are required.\\n');
    process.exitCode = 1;
  }
}

if (require.main === module) {
  try { main(); }
  catch (error) {
    process.stderr.write(String(error && error.message || 'DOCKER_RUNTIME_VERSION_CHECK_FAILED') + '\\n');
    process.exitCode = 1;
  }
}

module.exports = { evaluateDockerRuntimeVersions, isAtLeast, parseVersion };
