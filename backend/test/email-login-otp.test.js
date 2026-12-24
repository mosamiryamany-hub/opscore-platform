'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const {
  createEmailOtp,
  codeDigest,
  normalizeEmail,
  validEmail,
  OTP_TTL_MS,
  OTP_MAX_ATTEMPTS
} = require('../src/email-login-otp');

function memoryDb() {
  const db = new DatabaseSync(':memory:');
  return db;
}


test('production OTP adapter can skip schema DDL after migrations', () => {
  const db = {
    exec() { throw new Error('OTP_RUNTIME_SCHEMA_DDL_FORBIDDEN'); },
    prepare() { return { get() { return null; }, run() { return { changes: 1 }; } }; }
  };
  assert.doesNotThrow(() => createEmailOtp({
    db,
    ensureSchema: false,
    secret: 's'.repeat(32),
    sendEmail: async () => ({})
  }));
});

test('email OTP normalizes identity before calculating a keyed digest', () => {
  assert.equal(normalizeEmail('  PERSON@Example.COM '), 'person@example.com');
  assert.equal(
    codeDigest(' PERSON@example.com ', '012345', 'a'.repeat(32)),
    codeDigest('person@example.com', '012345', 'a'.repeat(32))
  );
});

test('email OTP digest is keyed and does not expose the six digit code', () => {
  const digest = codeDigest('person@example.com', '012345', 'a'.repeat(32));
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.notEqual(digest, '012345');
  assert.notEqual(digest, codeDigest('person@example.com', '012345', 'b'.repeat(32)));
});

test('email OTP policy is bounded and email syntax is normalized', () => {
  assert.equal(validEmail(normalizeEmail(' User@Example.com ')), true);
  assert.equal(validEmail(normalizeEmail('not-an-email')), false);
  assert.equal(OTP_TTL_MS, 10 * 60 * 1000);
  assert.equal(OTP_MAX_ATTEMPTS, 5);
});

test('issue stores only the digest and consumes once', async () => {
  const db = memoryDb();
  let sent = null;
  let now = 1_700_000_000_000;
  const otp = createEmailOtp({
    db,
    secret: 's'.repeat(32),
    clock: () => now,
    sendEmail: async (msg) => { sent = msg; return { id: 'mail-1' }; },
    userExists: () => true
  });
  await otp.issue('User@Example.com', '1.2.3.4');
  assert.ok(sent);
  assert.match(sent.text, /\b\d{6}\b/);
  const code = sent.text.match(/\b(\d{6})\b/)[1];
  const row = db.prepare('SELECT code_hash, consumed_at FROM email_login_otps WHERE email=?').get('user@example.com');
  assert.equal(row.code_hash, codeDigest('user@example.com', code, 's'.repeat(32)));
  assert.equal(row.consumed_at, null);
  assert.equal(otp.consume('user@example.com', code), true);
  assert.equal(otp.consume('user@example.com', code), false);
});

test('wrong code increments attempts and locks after max', async () => {
  const db = memoryDb();
  let code = null;
  const otp = createEmailOtp({
    db,
    secret: 's'.repeat(32),
    sendEmail: async (msg) => { code = msg.text.match(/\b(\d{6})\b/)[1]; },
    userExists: () => true
  });
  await otp.issue('a@b.co', '10.0.0.1');
  for (let i = 0; i < OTP_MAX_ATTEMPTS; i++) {
    assert.equal(otp.consume('a@b.co', '000000'), false);
  }
  assert.equal(otp.consume('a@b.co', code), false);
});

test('resend cooldown accepts silently and sends no second code', async () => {
  const db = memoryDb();
  let now = 1_000_000;
  let sent = 0;
  const otp = createEmailOtp({
    db,
    secret: 's'.repeat(32),
    clock: () => now,
    sendEmail: async () => { sent += 1; },
    userExists: () => true
  });
  await otp.issue('a@b.co', '10.0.0.2');
  // Uniform acceptance: a 429 here would disclose that the address exists.
  assert.deepEqual(await otp.issue('a@b.co', '10.0.0.2'), { accepted: true });
  assert.equal(sent, 1);
  now += 61_000;
  await otp.issue('a@b.co', '10.0.0.2');
  assert.equal(sent, 2);
});

test('unknown accounts accept without sending mail', async () => {
  const db = memoryDb();
  let sent = 0;
  const otp = createEmailOtp({
    db,
    secret: 's'.repeat(32),
    sendEmail: async () => { sent += 1; },
    userExists: () => false
  });
  const out = await otp.issue('ghost@example.com', '10.0.0.3');
  assert.deepEqual(out, { accepted: true });
  assert.equal(sent, 0);
});

test('email OTP budget rejects requests after eight per email in fifteen minutes', async () => {
  const db = memoryDb();
  let sent = 0;
  const otp = createEmailOtp({
    db,
    secret: 's'.repeat(32),
    clock: () => 1_700_000_000_000,
    sendEmail: async () => { sent += 1; },
    userExists: () => true
  });
  for (let i = 1; i <= 8; i++) {
    await otp.issue('limit@example.com', '198.51.100.' + i);
  }
  await assert.rejects(
    () => otp.issue('limit@example.com', '198.51.100.99'),
    /OTP_RATE_LIMITED/
  );
  // Cooldown still sends only one code even though the email budget is consumed.
  assert.equal(sent, 1);
});

test('email OTP IP budget rejects the twenty-first request in fifteen minutes', async () => {
  const db = memoryDb();
  let sent = 0;
  const otp = createEmailOtp({
    db,
    secret: 's'.repeat(32),
    clock: () => 1_700_000_000_000,
    sendEmail: async () => { sent += 1; },
    userExists: () => true
  });
  for (let i = 1; i <= 20; i++) {
    await otp.issue('person' + i + '@example.com', '203.0.113.77');
  }
  await assert.rejects(
    () => otp.issue('person21@example.com', '203.0.113.77'),
    /OTP_RATE_LIMITED/
  );
  assert.equal(sent, 20);
});

test('expired code cannot be consumed', async () => {
  const db = memoryDb();
  let now = 5_000_000;
  let code = null;
  const otp = createEmailOtp({
    db,
    secret: 's'.repeat(32),
    clock: () => now,
    sendEmail: async (msg) => { code = msg.text.match(/\b(\d{6})\b/)[1]; },
    userExists: () => true
  });
  await otp.issue('x@y.z', '10.0.0.4');
  now += OTP_TTL_MS + 1;
  assert.equal(otp.consume('x@y.z', code), false);
});
