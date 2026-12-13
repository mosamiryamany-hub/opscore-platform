'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { status, sendWhatsAppTemplate, sendEmail, startSipCall } = require('../src/contact-center-channel-adapters');
const { status: contactCenterStatus } = require('../src/ai-contact-center');

function approval() { return { approved: true, approvalRef: 'approval-1', consentRef: 'consent-1', idempotencyKey: 'idem-1' }; }
function callbacks() {
  const events = [];
  return {
    events,
    authorize: async evidence => { events.push({ kind: 'authorize', evidence }); return true; },
    audit: async event => { events.push({ kind: 'audit', event }); },
    fetch: async (url, options) => {
      events.push({ kind: 'fetch', url, options });
      return { ok: true, status: 200, text: async () => JSON.stringify({ messages: [{ id: 'provider-message-1' }], id: 'email-message-1', sid: 'CA' + '1'.repeat(32) }) };
    }
  };
}

test('channel status distinguishes adapter code from provider configuration and live proof', () => {
  const out = status({});
  assert.equal(out.whatsapp.adapterImplemented, true);
  assert.equal(out.email.adapterImplemented, true);
  assert.equal(out.sip.adapterImplemented, true);
  assert.equal(out.whatsapp.configured, false);
  assert.equal(out.externalDeliveryVerified, false);
});

test('WhatsApp sends only approved template messages to the fixed Meta endpoint', async () => {
  const env = { OPSC_WHATSAPP_ACCESS_TOKEN: 'token', OPSC_WHATSAPP_PHONE_NUMBER_ID: '123456789012345', OPSC_WHATSAPP_GRAPH_VERSION: 'v22.0' };
  const cb = callbacks();
  const out = await sendWhatsAppTemplate({ to: '+201001234567', templateName: 'service_update', languageCode: 'ar', approval: approval() }, env, cb);
  const call = cb.events.find(x => x.kind === 'fetch');
  assert.equal(out.accepted, true);
  assert.equal(call.url, 'https://graph.facebook.com/v22.0/123456789012345/messages');
  assert.equal(call.options.redirect, 'error');
  assert.equal(JSON.parse(call.options.body).type, 'template');
  assert.equal(cb.events[0].kind, 'authorize');
  assert.equal(cb.events[1].kind, 'audit');
  assert.equal(cb.events.at(-1).kind, 'audit');
});

test('provider sends fail closed without persisted approval and consent verifier', async () => {
  const env = { OPSC_WHATSAPP_ACCESS_TOKEN: 'token', OPSC_WHATSAPP_PHONE_NUMBER_ID: '123456789012345', OPSC_WHATSAPP_GRAPH_VERSION: 'v22.0' };
  let called = false;
  await assert.rejects(() => sendWhatsAppTemplate({ to: '+201001234567', templateName: 'service_update', languageCode: 'ar', approval: approval() }, env, { fetch: async () => { called = true; } }), /CHANNEL_GOVERNANCE_ADAPTERS_REQUIRED/);
  assert.equal(called, false);
  const cb = callbacks(); cb.authorize = async () => false;
  await assert.rejects(() => sendWhatsAppTemplate({ to: '+201001234567', templateName: 'service_update', languageCode: 'ar', approval: approval() }, env, cb), /CHANNEL_APPROVAL_NOT_VERIFIED/);
  assert.equal(cb.events.some(x => x.kind === 'fetch'), false);
});

test('Resend email adapter sends plain text only with provider idempotency key', async () => {
  const env = { OPSC_EMAIL_PROVIDER: 'resend', OPSC_RESEND_API_KEY: 'secret', OPSC_EMAIL_FROM: 'ops@example.com' };
  const cb = callbacks();
  const out = await sendEmail({ to: 'customer@example.net', subject: 'Service update', text: 'Your appointment is confirmed.', approval: approval() }, env, cb);
  const call = cb.events.find(x => x.kind === 'fetch');
  assert.equal(out.accepted, true);
  assert.equal(call.url, 'https://api.resend.com/emails');
  assert.equal(call.options.headers['idempotency-key'], 'idem-1');
  assert.equal(JSON.parse(call.options.body).text, 'Your appointment is confirmed.');
  assert.equal(Object.hasOwn(JSON.parse(call.options.body), 'html'), false);
});

test('Twilio SIP adapter enforces SIP and TwiML host allowlists', async () => {
  const env = {
    OPSC_SIP_PROVIDER: 'twilio',
    OPSC_TWILIO_ACCOUNT_SID: 'AC' + 'a'.repeat(32),
    OPSC_TWILIO_AUTH_TOKEN: 't'.repeat(32),
    OPSC_TWILIO_FROM_NUMBER: '+12025550123',
    OPSC_TWILIO_SIP_TWIML_URL: 'https://voice.example.com/twiml',
    OPSC_TWILIO_TWIML_HOST_ALLOWLIST: 'voice.example.com',
    OPSC_SIP_DOMAIN_ALLOWLIST: 'pbx.example.com'
  };
  const cb = callbacks();
  const out = await startSipCall({ to: 'sip:technician@pbx.example.com', approval: approval() }, env, cb);
  const call = cb.events.find(x => x.kind === 'fetch');
  assert.equal(out.accepted, true);
  assert.match(call.url, /^https:\/\/api\.twilio\.com\/2010-04-01\/Accounts\//);
  assert.equal(call.options.redirect, 'error');
  assert.match(call.options.body, /sip%3Atechnician%40pbx\.example\.com/);
  await assert.rejects(() => startSipCall({ to: 'sip:attacker@evil.example', approval: approval() }, env, callbacks()), /SIP_DESTINATION_DOMAIN_NOT_ALLOWED/);
});

test('provider identifiers and recipient values are validated before network activity', async () => {
  const env = { OPSC_WHATSAPP_ACCESS_TOKEN: 'token', OPSC_WHATSAPP_PHONE_NUMBER_ID: 'not-a-number', OPSC_WHATSAPP_GRAPH_VERSION: 'v22.0' };
  await assert.rejects(() => sendWhatsAppTemplate({ to: '+201001234567', templateName: 'ok', languageCode: 'en', approval: approval() }, env, callbacks()), /WHATSAPP_PROVIDER_NOT_CONFIGURED/);
});

test('contact center capability status exposes adapter readiness without claiming connectivity', () => {
  const out = contactCenterStatus({});
  assert.equal(out.channels.pstnSipWhatsAppEmail, 'adapters_implemented_credentials_required');
  assert.equal(out.channels.whatsapp.adapterImplemented, true);
  assert.equal(out.channels.email.adapterImplemented, true);
  assert.equal(out.channels.sip.adapterImplemented, true);
  assert.equal(out.externalDeliveryVerified, false);
});

test('email subject rejects CR, LF and NUL before provider activity', async () => {
  const env = { OPSC_EMAIL_PROVIDER: 'resend', OPSC_RESEND_API_KEY: 're_test_key', OPSC_EMAIL_FROM: 'ops@example.com' };
  for (const subject of ['first\\rsecond', 'first\\nsecond', 'first\\0second']) {
    await assert.rejects(
      () => sendEmail({ to: 'customer@example.com', subject, text: 'approved message', approval: approval() }, env, callbacks()),
      /EMAIL_MESSAGE_INVALID/
    );
  }
});
