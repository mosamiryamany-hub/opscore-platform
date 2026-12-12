'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('self-hosted compose publishes Postgres only on loopback', () => {
  const yml = fs.readFileSync(path.join(__dirname, '../docker-compose.self-hosted.yml'), 'utf8');
  assert.match(yml, /127\.0\.0\.1:\$\{POSTGRES_PORT/);
  assert.doesNotMatch(yml, /^\s*-\s*["']?\$\{POSTGRES_PORT/m);
  assert.match(yml, /opscore-internal/);
  // db must not use host network
  assert.doesNotMatch(yml, /network_mode:\s*host/);
});

test('self-hosted compose pins Caddy image by digest', () => {
  const yml = fs.readFileSync(path.join(__dirname, '../docker-compose.self-hosted.yml'), 'utf8');
  assert.match(yml, /caddy:2\.10\.2-alpine@sha256:[a-f0-9]{64}/);
});

test('self-hosted build images carry the exact source commit as OCI provenance', () => {
  const yml = fs.readFileSync(path.join(__dirname, '../docker-compose.self-hosted.yml'), 'utf8');
  const dockerfile = fs.readFileSync(path.join(__dirname, '../docker/Dockerfile'), 'utf8');
  assert.match(dockerfile, /ARG OPSCORE_SOURCE_COMMIT=unknown/);
  assert.match(dockerfile, /org\.opencontainers\.image\.revision/);
  assert.equal((yml.match(/OPSCORE_SOURCE_COMMIT:\s*\$\{OPSC_SOURCE_COMMIT:-unknown\}/g) || []).length, 4);
});

test('self-hosted compose configures log rotation options', () => {
  const yml = fs.readFileSync(path.join(__dirname, '../docker-compose.self-hosted.yml'), 'utf8');
  assert.match(yml, /max-size:\s*"20m"/);
  assert.match(yml, /max-file:\s*"5"/);
});

test('self-hosted compose declares app memory/cpu limits', () => {
  const yml = fs.readFileSync(path.join(__dirname, '../docker-compose.self-hosted.yml'), 'utf8');
  assert.match(yml, /memory:\s*1536M/);
  assert.match(yml, /cpus:\s*"2\.0"/);
});
