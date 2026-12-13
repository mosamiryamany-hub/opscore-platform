'use strict';
const crypto = require('node:crypto');

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const E164_RE = /^\+[1-9]\d{7,14}$/;

function status(env = process.env) {
  const graphVersion = String(env.OPSC_WHATSAPP_GRAPH_VERSION || '');
  const whatsapp = Boolean(env.OPSC_WHATSAPP_ACCESS_TOKEN && /^\d{5,30}$/.test(String(env.OPSC_WHATSAPP_PHONE_NUMBER_ID || '')) && /^v\d+\.\d+$/.test(graphVersion));
  const email = String(env.OPSC_EMAIL_PROVIDER || '').toLowerCase() === 'resend' && Boolean(env.OPSC_RESEND_API_KEY) && EMAIL_RE.test(String(env.OPSC_EMAIL_FROM || ''));
  const sip = String(env.OPSC_SIP_PROVIDER || '').toLowerCase() === 'twilio'
    && /^AC[0-9a-fA-F]{32}$/.test(String(env.OPSC_TWILIO_ACCOUNT_SID || ''))
    && String(env.OPSC_TWILIO_AUTH_TOKEN || '').length >= 16
    && E164_RE.test(String(env.OPSC_TWILIO_FROM_NUMBER || ''))
    && Boolean(env.OPSC_TWILIO_SIP_TWIML_URL)
    && Boolean(String(env.OPSC_TWILIO_TWIML_HOST_ALLOWLIST || '').trim())
    && Boolean(String(env.OPSC_SIP_DOMAIN_ALLOWLIST || '').trim());
  return {
    schemaVersion: 'opscore.contact-center-channel-adapters.v1',
    whatsapp: { provider: 'meta-whatsapp-cloud', adapterImplemented: true, configured: whatsapp, status: whatsapp ? 'CONFIGURED_NOT_LIVE_TESTED' : 'CREDENTIALS_REQUIRED' },
    email: { provider: 'resend', adapterImplemented: true, configured: email, status: email ? 'CONFIGURED_NOT_LIVE_TESTED' : 'CREDENTIALS_REQUIRED' },
    sip: { provider: 'twilio-sip', adapterImplemented: true, configured: sip, status: sip ? 'CONFIGURED_NOT_LIVE_TESTED' : 'CREDENTIALS_REQUIRED' },
    externalDeliveryVerified: false
  };
}
function hash(value) { return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex'); }
async function authorizeAndAudit(channel, destination, approval, callbacks) {
  if (!approval || approval.approved !== true || typeof approval.approvalRef !== 'string' || !approval.approvalRef.trim()
      || typeof approval.consentRef !== 'string' || !approval.consentRef.trim()
      || typeof approval.idempotencyKey !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(approval.idempotencyKey)
      || approval.approvalRef.length > 128 || approval.consentRef.length > 128) throw new Error('CHANNEL_APPROVAL_AND_CONSENT_REQUIRED');
  if (typeof callbacks?.authorize !== 'function' || typeof callbacks?.audit !== 'function') throw new Error('CHANNEL_GOVERNANCE_ADAPTERS_REQUIRED');
  const evidence = {
    channel,
    destinationSha256: hash(destination),
    approvalRef: approval.approvalRef.slice(0, 128),
    consentRef: approval.consentRef.slice(0, 128),
    idempotencyKey: approval.idempotencyKey.slice(0, 128)
  };
  const allowed = await callbacks.authorize(evidence);
  if (allowed !== true) throw new Error('CHANNEL_APPROVAL_NOT_VERIFIED');
  await callbacks.audit({ action: 'external_delivery_requested', ...evidence });
  return evidence;
}
async function parseProviderResponse(response, channel) {
  const raw = await response.text();
  let payload = {};
  try { payload = raw ? JSON.parse(raw) : {}; } catch { throw new Error(channel + '_PROVIDER_INVALID_RESPONSE'); }
  if (!response.ok) throw new Error(channel + '_PROVIDER_HTTP_' + response.status);
  return payload;
}
async function sendWhatsAppTemplate(input, env = process.env, callbacks = {}) {
  const cfg = status(env).whatsapp;
  if (!cfg.configured) throw new Error('WHATSAPP_PROVIDER_NOT_CONFIGURED');
  const to = String(input?.to || '');
  if (!E164_RE.test(to)) throw new Error('WHATSAPP_RECIPIENT_INVALID');
  const templateName = String(input?.templateName || '');
  const languageCode = String(input?.languageCode || '');
  if (!/^[a-z0-9_]{1,128}$/i.test(templateName) || !/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(languageCode)) throw new Error('WHATSAPP_TEMPLATE_INVALID');
  const components = input.components === undefined ? [] : input.components;
  if (!Array.isArray(components) || components.length > 10 || components.some(x => !x || typeof x !== 'object' || Array.isArray(x)) || Buffer.byteLength(JSON.stringify(components), 'utf8') > 16000) throw new Error('WHATSAPP_COMPONENTS_INVALID');
  const evidence = await authorizeAndAudit('whatsapp', to, input.approval, callbacks);
  const url = 'https://graph.facebook.com/' + env.OPSC_WHATSAPP_GRAPH_VERSION + '/' + env.OPSC_WHATSAPP_PHONE_NUMBER_ID + '/messages';
  const fetchImpl = callbacks.fetch || fetch;
  const response = await fetchImpl(url, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { authorization: 'Bearer ' + env.OPSC_WHATSAPP_ACCESS_TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'template', template: { name: templateName, language: { code: languageCode }, ...(components.length ? { components } : {}) } })
  });
  const payload = await parseProviderResponse(response, 'WHATSAPP');
  const providerMessageId = String(payload.messages?.[0]?.id || '');
  if (!providerMessageId) throw new Error('WHATSAPP_PROVIDER_ACCEPTANCE_ID_MISSING');
  await callbacks.audit({ action: 'external_delivery_accepted', ...evidence, provider: 'meta-whatsapp-cloud', providerMessageId: providerMessageId.slice(0, 180) });
  return { channel: 'whatsapp', accepted: true, providerMessageId, destinationSha256: evidence.destinationSha256 };
}
async function sendEmail(input, env = process.env, callbacks = {}) {
  const cfg = status(env).email;
  if (!cfg.configured) throw new Error('EMAIL_PROVIDER_NOT_CONFIGURED');
  const to = String(input?.to || '');
  const from = String(env.OPSC_EMAIL_FROM || '');
  const subject = String(input?.subject || '');
  const textBody = String(input?.text || '');
  if (!EMAIL_RE.test(to) || !EMAIL_RE.test(from) || !subject.trim() || subject.length > 200 || /[\\r\\n\\0]/.test(subject) || !textBody.trim() || textBody.length > 20000) throw new Error('EMAIL_MESSAGE_INVALID');
  const evidence = await authorizeAndAudit('email', to, input.approval, callbacks);
  const fetchImpl = callbacks.fetch || fetch;
  const response = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { authorization: 'Bearer ' + env.OPSC_RESEND_API_KEY, 'content-type': 'application/json', 'idempotency-key': input.approval.idempotencyKey },
    body: JSON.stringify({ from, to: [to], subject, text: textBody })
  });
  const payload = await parseProviderResponse(response, 'EMAIL');
  const providerMessageId = String(payload.id || '');
  if (!providerMessageId) throw new Error('EMAIL_PROVIDER_ACCEPTANCE_ID_MISSING');
  await callbacks.audit({ action: 'external_delivery_accepted', ...evidence, provider: 'resend', providerMessageId: providerMessageId.slice(0, 180) });
  return { channel: 'email', accepted: true, providerMessageId, destinationSha256: evidence.destinationSha256 };
}
async function startSipCall(input, env = process.env, callbacks = {}) {
  const cfg = status(env).sip;
  if (!cfg.configured) throw new Error('SIP_PROVIDER_NOT_CONFIGURED');
  const to = String(input?.to || '');
  const match = /^sip:([A-Za-z0-9_.+-]{1,128})@([A-Za-z0-9.-]{1,253})$/i.exec(to);
  if (!match) throw new Error('SIP_DESTINATION_INVALID');
  const allowedDomains = String(env.OPSC_SIP_DOMAIN_ALLOWLIST || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  if (!allowedDomains.length || !allowedDomains.includes(match[2].toLowerCase())) throw new Error('SIP_DESTINATION_DOMAIN_NOT_ALLOWED');
  const twimlUrl = new URL(env.OPSC_TWILIO_SIP_TWIML_URL);
  const allowedTwimlHosts = String(env.OPSC_TWILIO_TWIML_HOST_ALLOWLIST || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  if (twimlUrl.protocol !== 'https:' || twimlUrl.username || twimlUrl.password || twimlUrl.hash || !allowedTwimlHosts.includes(twimlUrl.hostname.toLowerCase())) throw new Error('SIP_TWIML_URL_NOT_ALLOWLISTED');
  if (!E164_RE.test(String(env.OPSC_TWILIO_FROM_NUMBER || ''))) throw new Error('SIP_CALLER_ID_INVALID');
  const evidence = await authorizeAndAudit('sip', to, input.approval, callbacks);
  const sid = String(env.OPSC_TWILIO_ACCOUNT_SID || '');
  if (!/^AC[0-9a-fA-F]{32}$/.test(sid)) throw new Error('TWILIO_ACCOUNT_SID_INVALID');
  const token = String(env.OPSC_TWILIO_AUTH_TOKEN || '');
  if (token.length < 16 || token.length > 256) throw new Error('TWILIO_AUTH_TOKEN_INVALID');
  const auth = Buffer.from(sid + ':' + token).toString('base64');
  const form = new URLSearchParams({ To: to, From: env.OPSC_TWILIO_FROM_NUMBER, Url: twimlUrl.toString(), Method: 'POST' });
  const fetchImpl = callbacks.fetch || fetch;
  const response = await fetchImpl('https://api.twilio.com/2010-04-01/Accounts/' + sid + '/Calls.json', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { authorization: 'Basic ' + auth, 'content-type': 'application/x-www-form-urlencoded', 'I-Twilio-Idempotency-Token': input.approval.idempotencyKey },
    body: form.toString()
  });
  const payload = await parseProviderResponse(response, 'SIP');
  const callSid = String(payload.sid || '');
  if (!callSid) throw new Error('SIP_PROVIDER_ACCEPTANCE_ID_MISSING');
  await callbacks.audit({ action: 'external_delivery_accepted', ...evidence, provider: 'twilio-sip', providerMessageId: callSid.slice(0, 180) });
  return { channel: 'sip', accepted: true, callSid, destinationSha256: evidence.destinationSha256 };
}
module.exports = { status, sendWhatsAppTemplate, sendEmail, startSipCall };
