'use strict';
// Contract tests for the newsletter dead-letter (quarantine) plane.
// These assert the migration's invariants and the replay state machine.
// Live database behaviour is exercised by the Postgres-backed CI workflow;
// these tests never claim a real send happened.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const MIGRATION = path.join(__dirname, '..', 'sql', 'postgres', '131_newsletter_dead_letter.sql');
const sql = fs.readFileSync(MIGRATION, 'utf8');

test('dead-letter table exists with a unique key per campaign and email', () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.newsletter_dead_letter/);
  assert.match(sql, /UNIQUE \(campaign_id, email\)/);
  assert.match(sql, /CHECK \(status IN \('quarantined','replayed','discarded'\)\)/);
});

test('mark_failed quarantines in the same function that records the failure', () => {
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.opscore_newsletter_mark_failed/);
  assert.match(sql, /IF v_status = 'failed' THEN/);
  assert.match(sql, /INSERT INTO public\.newsletter_dead_letter/);
  assert.match(sql, /ON CONFLICT \(campaign_id, email\) DO UPDATE/);
});

test('the failure function keeps its original signature so callers are unaffected', () => {
  assert.match(sql, /p_campaign text, p_email text, p_error text, p_final boolean,\s*\n?\s*p_retry_at text, p_worker text, p_lease_token text/);
  assert.match(sql, /RETURN 'not_claimed';/);
  assert.match(sql, /RETURN 'recorded';/);
});

test('every function is SECURITY DEFINER with a pinned search_path', () => {
  const definer = sql.match(/SECURITY DEFINER/g) || [];
  const pinned = sql.match(/SET search_path = pg_catalog, public, pg_temp/g) || [];
  assert.equal(definer.length, 3);
  assert.equal(pinned.length, 3);
});

test('replay requires an operator and resets the attempt budget', () => {
  assert.match(sql, /NEWSLETTER_REPLAY_OPERATOR_REQUIRED/);
  assert.match(sql, /SET status = 'queued',\s*\n\s*attempts = 0/);
  assert.match(sql, /WHERE campaign_id = p_campaign AND email = p_email AND status = 'failed'/);
  assert.match(sql, /RETURN 'not_quarantined';/);
});

test('replay only requeues exhausted rows', () => {
  const start = sql.indexOf('CREATE OR REPLACE FUNCTION public.opscore_newsletter_replay_dead_letter');
  const end = sql.indexOf('CREATE OR REPLACE FUNCTION public.opscore_newsletter_discard_dead_letter');
  const body = sql.slice(start, end);
  assert.ok(start > -1 && end > start);
  assert.ok(body.includes("AND status = 'failed'"));
  assert.ok(!body.includes("AND status = 'queued'"));
});

// In-memory model of the documented state machine, to prove the semantics the
// SQL encodes: exhaustion quarantines, replay requeues, re-failure re-quarantines.
function makeModel() {
  const queue = new Map();
  const dl = new Map();
  const key = (c, e) => c + '|' + e;
  return {
    queue, dl,
    markFailed(c, e, final, err) {
      const row = queue.get(key(c, e));
      if (!row || row.status !== 'queued') return 'not_claimed';
      row.attempts += 1;
      row.status = final || row.attempts >= 5 ? 'failed' : 'queued';
      row.last_error = err;
      if (row.status === 'failed') {
        dl.set(key(c, e), { status: 'quarantined', attempts: row.attempts, last_error: err, replayed_by: null });
      }
      return 'recorded';
    },
    replay(c, e, operator) {
      if (!operator) throw new Error('NEWSLETTER_REPLAY_OPERATOR_REQUIRED');
      const row = queue.get(key(c, e));
      const d = dl.get(key(c, e));
      if (!row || row.status !== 'failed' || !d || d.status !== 'quarantined') return 'not_quarantined';
      row.status = 'queued'; row.attempts = 0; row.last_error = null;
      d.status = 'replayed'; d.replayed_by = operator;
      return 'replayed';
    },
    discard(c, e, operator) {
      if (!operator) throw new Error('NEWSLETTER_DISCARD_OPERATOR_REQUIRED');
      const d = dl.get(key(c, e));
      if (!d || d.status !== 'quarantined') return 'not_quarantined';
      d.status = 'discarded'; d.replayed_by = operator;
      return 'discarded';
    }
  };
}

test('exhaustion after five transient failures quarantines exactly once', () => {
  const m = makeModel();
  m.queue.set('cmp1|a@example.test', { status: 'queued', attempts: 0, last_error: null });
  for (let i = 0; i < 5; i += 1) m.markFailed('cmp1', 'a@example.test', false, 'provider_503');
  assert.equal(m.queue.get('cmp1|a@example.test').status, 'failed');
  assert.equal(m.dl.get('cmp1|a@example.test').status, 'quarantined');
  assert.equal(m.markFailed('cmp1', 'a@example.test', false, 'provider_503'), 'not_claimed');
  assert.equal(m.dl.size, 1);
});

test('a permanent failure quarantines on the first attempt', () => {
  const m = makeModel();
  m.queue.set('cmp2|b@example.test', { status: 'queued', attempts: 0, last_error: null });
  m.markFailed('cmp2', 'b@example.test', true, 'provider_400');
  assert.equal(m.dl.get('cmp2|b@example.test').status, 'quarantined');
  assert.equal(m.dl.get('cmp2|b@example.test').attempts, 1);
});

test('replay requeues with a fresh budget and a re-failure re-quarantines', () => {
  const m = makeModel();
  m.queue.set('cmp3|c@example.test', { status: 'queued', attempts: 0, last_error: null });
  m.markFailed('cmp3', 'c@example.test', true, 'provider_400');
  assert.equal(m.replay('cmp3', 'c@example.test', 'ops@example.test'), 'replayed');
  assert.equal(m.queue.get('cmp3|c@example.test').attempts, 0);
  assert.equal(m.queue.get('cmp3|c@example.test').status, 'queued');
  assert.equal(m.dl.get('cmp3|c@example.test').status, 'replayed');
  m.markFailed('cmp3', 'c@example.test', true, 'provider_400');
  assert.equal(m.dl.get('cmp3|c@example.test').status, 'quarantined');
  assert.equal(m.dl.get('cmp3|c@example.test').replayed_by, null);
});

test('replay and discard refuse to act without an operator', () => {
  const m = makeModel();
  m.queue.set('cmp4|d@example.test', { status: 'queued', attempts: 0, last_error: null });
  m.markFailed('cmp4', 'd@example.test', true, 'provider_400');
  assert.throws(() => m.replay('cmp4', 'd@example.test', ''), /OPERATOR_REQUIRED/);
  assert.throws(() => m.discard('cmp4', 'd@example.test', ''), /OPERATOR_REQUIRED/);
  assert.equal(m.discard('cmp4', 'd@example.test', 'ops@example.test'), 'discarded');
  assert.equal(m.replay('cmp4', 'd@example.test', 'ops@example.test'), 'not_quarantined');
});

test('replay requires the dead-letter row to still be quarantined', () => {
  const body = sql.slice(
    sql.indexOf('CREATE OR REPLACE FUNCTION public.opscore_newsletter_replay_dead_letter'),
    sql.indexOf('CREATE OR REPLACE FUNCTION public.opscore_newsletter_discard_dead_letter')
  );
  assert.ok(body.includes("v_dlq_status IS DISTINCT FROM 'quarantined'"));
  assert.ok(body.includes("AND status = 'quarantined'"));
});

test('replay and discard lock rows before deciding, and verify affected rows', () => {
  const replay = sql.slice(
    sql.indexOf('CREATE OR REPLACE FUNCTION public.opscore_newsletter_replay_dead_letter'),
    sql.indexOf('CREATE OR REPLACE FUNCTION public.opscore_newsletter_discard_dead_letter')
  );
  const discard = sql.slice(
    sql.indexOf('CREATE OR REPLACE FUNCTION public.opscore_newsletter_discard_dead_letter'),
    sql.indexOf('DO $verify$')
  );
  // queue row locked before the dead-letter row, matching mark_failed's lock order
  assert.ok(replay.indexOf('newsletter_send_queue') < replay.indexOf('newsletter_dead_letter'));
  assert.ok(replay.includes('FOR UPDATE'));
  assert.ok(replay.includes('GET DIAGNOSTICS v_queue_rows = ROW_COUNT'));
  assert.ok(replay.includes('NEWSLETTER_REPLAY_DLQ_RACE'));
  assert.ok(discard.includes('FOR UPDATE'));
  assert.ok(discard.includes('GET DIAGNOSTICS v_rows = ROW_COUNT'));
});

test('a discarded message can never be replayed or resent', () => {
  const m = makeModel();
  m.queue.set('cmp6|f@example.test', { status: 'queued', attempts: 0, last_error: null });
  m.markFailed('cmp6', 'f@example.test', true, 'provider_400');
  assert.equal(m.discard('cmp6', 'f@example.test', 'ops@example.test'), 'discarded');
  assert.equal(m.replay('cmp6', 'f@example.test', 'ops@example.test'), 'not_quarantined');
  assert.equal(m.queue.get('cmp6|f@example.test').status, 'failed');
  assert.equal(m.dl.get('cmp6|f@example.test').status, 'discarded');
});

test('a quarantined send is never resent without an explicit replay', () => {
  const m = makeModel();
  m.queue.set('cmp5|e@example.test', { status: 'queued', attempts: 0, last_error: null });
  m.markFailed('cmp5', 'e@example.test', true, 'provider_400');
  const row = m.queue.get('cmp5|e@example.test');
  assert.equal(row.status, 'failed');
  assert.notEqual(row.status, 'queued');
});
