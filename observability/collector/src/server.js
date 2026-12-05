'use strict';

// OpsCore durable metrics collector.
// POST /ingest  - authenticated OTLP/HTTP JSON metrics from any OpsCore instance
// GET  /metrics - Prometheus exposition of the aggregated, reset-corrected totals
// GET  /health  - liveness plus instance counters

const http = require('node:http');
const crypto = require('node:crypto');
const { Aggregator, IngestError } = require('./aggregator');
const { normalizeOtlpMetrics } = require('./otlp-ingest');
const { renderMetrics } = require('./prometheus');

const MAX_BODY_BYTES = 512 * 1024;
const MAX_CLOCK_SKEW_SECONDS = 5 * 60;

function timingSafeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function signature(secret, timestamp, rawBody) {
  return crypto.createHmac('sha256', secret).update(timestamp + '.' + rawBody).digest('hex');
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}

function readBody(req) {
  return new Promise(function (resolve, reject) {
    const chunks = [];
    let size = 0;
    req.on('data', function (chunk) {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new IngestError('BODY_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', function () { resolve(Buffer.concat(chunks).toString('utf8')); });
    req.on('error', reject);
  });
}

function createCollector(options) {
  const opts = options || {};
  const aggregator = opts.aggregator || new Aggregator({ now: opts.now });
  const now = opts.now || function () { return Date.now(); };
  const hmacKey = opts.hmacKey || '';
  const metricsToken = opts.metricsToken || '';
  const service = opts.service || 'opscore';
  const version = opts.version || '1.0.0';

  const server = http.createServer(async function (req, res) {
    const url = new URL(req.url || '/', 'http://collector.local');

    if (req.method === 'GET' && url.pathname === '/health') {
      const snapshot = aggregator.snapshot();
      return sendJson(res, 200, {
        ok: true,
        instances: snapshot.instances,
        staleInstances: snapshot.staleInstances,
        lastIngestMs: snapshot.lastIngestMs
      });
    }

    if (req.method === 'GET' && url.pathname === '/metrics') {
      if (metricsToken) {
        const supplied = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
        if (!timingSafeEqual(supplied, metricsToken)) return sendJson(res, 401, { error: { code: 'UNAUTHENTICATED' } });
      }
      const body = renderMetrics(aggregator.snapshot(), { service: service, version: version });
      res.writeHead(200, { 'content-type': 'text/plain; version=0.0.4; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(body);
    }

    if (req.method === 'POST' && url.pathname === '/ingest') {
      if (!hmacKey) return sendJson(res, 503, { error: { code: 'INGEST_NOT_CONFIGURED' } });
      const timestamp = String(req.headers['x-opscore-timestamp'] || '').trim();
      const supplied = String(req.headers['x-opscore-signature'] || '').trim();
      if (!/^\d{10,14}$/.test(timestamp) || !/^[a-f0-9]{64}$/.test(supplied)) {
        return sendJson(res, 401, { error: { code: 'SIGNATURE_MISSING' } });
      }
      const skew = Math.abs(Math.floor(now() / 1000) - Number(timestamp));
      if (skew > MAX_CLOCK_SKEW_SECONDS) return sendJson(res, 401, { error: { code: 'TIMESTAMP_OUT_OF_WINDOW' } });
      let rawBody;
      try {
        rawBody = await readBody(req);
      } catch (error) {
        return sendJson(res, 413, { error: { code: 'BODY_TOO_LARGE' } });
      }
      if (!timingSafeEqual(supplied, signature(hmacKey, timestamp, rawBody))) {
        return sendJson(res, 401, { error: { code: 'SIGNATURE_INVALID' } });
      }
      let payload;
      try {
        payload = JSON.parse(rawBody);
      } catch (error) {
        return sendJson(res, 400, { error: { code: 'PAYLOAD_NOT_JSON' } });
      }
      try {
        const sample = normalizeOtlpMetrics(payload);
        const result = aggregator.ingest(sample);
        return sendJson(res, 202, { accepted: true, instanceId: sample.instanceId, reset: result.reset });
      } catch (error) {
        const code = error instanceof IngestError ? error.code : 'INGEST_FAILED';
        return sendJson(res, 422, { error: { code: code } });
      }
    }

    return sendJson(res, 404, { error: { code: 'NOT_FOUND' } });
  });

  return { server: server, aggregator: aggregator };
}

module.exports = { createCollector: createCollector, signature: signature };