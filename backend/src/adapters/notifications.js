'use strict';
/**
 * Buyer-environment notification adapters (REQ-01).
 *
 * Design rules (same honesty as Stripe):
 * - No free hosted Email/SMS/WhatsApp from this package.
 * - Buyer supplies provider credentials via env or per-tenant config.
 * - Missing credentials → fail-closed with explicit error codes (no silent fake send).
 * - Adapters only perform HTTPS calls to well-known provider APIs; they do not invent delivery.
 *
 * Supported channel keys: email | sms | whatsapp
 * Provider keys (env, optional overrides in DB config JSON):
 *   OPSC_NOTIFY_EMAIL_PROVIDER=resend|sendgrid|mailgun|none
 *   OPSC_NOTIFY_EMAIL_API_KEY=...
 *   OPSC_NOTIFY_EMAIL_FROM=...
 *   OPSC_NOTIFY_SMS_PROVIDER=twilio|none
 *   OPSC_NOTIFY_SMS_ACCOUNT_SID=...
 *   OPSC_NOTIFY_SMS_AUTH_TOKEN=...
 *   OPSC_NOTIFY_SMS_FROM=...
 *   OPSC_NOTIFY_WHATSAPP_PROVIDER=twilio|none
 *   OPSC_NOTIFY_WHATSAPP_FROM=whatsapp:+E.164
 */

const https = require('node:https');
const { URL } = require('node:url');

function env(name, fallback = '') {
  const v = process.env[name];
  return v == null || String(v).trim() === '' ? fallback : String(v).trim();
}

function postJson(urlString, headers, body, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    let u;
    try {
      u = new URL(urlString);
    } catch {
      return reject(Object.assign(new Error('NOTIFY_URL_INVALID'), { code: 'NOTIFY_URL_INVALID' }));
    }
    if (u.protocol !== 'https:') {
      return reject(Object.assign(new Error('NOTIFY_HTTPS_REQUIRED'), { code: 'NOTIFY_HTTPS_REQUIRED' }));
    }
    const payload = Buffer.from(JSON.stringify(body), 'utf8');
    const req = https.request(
      {
        protocol: u.protocol,
        hostname: u.hostname,
        port: u.port || 443,
        path: u.pathname + u.search,
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'content-length': payload.length,
          ...headers
        },
        timeout: timeoutMs
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          resolve({ statusCode: res.statusCode || 0, body: text });
        });
      }
    );
    req.on('timeout', () => {
      req.destroy();
      reject(Object.assign(new Error('NOTIFY_TIMEOUT'), { code: 'NOTIFY_TIMEOUT' }));
    });
    req.on('error', (e) => reject(Object.assign(e, { code: e.code || 'NOTIFY_NETWORK_ERROR' })));
    req.write(payload);
    req.end();
  });
}

function postFormBasic(urlString, username, password, form, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    let u;
    try {
      u = new URL(urlString);
    } catch {
      return reject(Object.assign(new Error('NOTIFY_URL_INVALID'), { code: 'NOTIFY_URL_INVALID' }));
    }
    if (u.protocol !== 'https:') {
      return reject(Object.assign(new Error('NOTIFY_HTTPS_REQUIRED'), { code: 'NOTIFY_HTTPS_REQUIRED' }));
    }
    const body = new URLSearchParams(form).toString();
    const auth = Buffer.from(`${username}:${password}`).toString('base64');
    const req = https.request(
      {
        protocol: u.protocol,
        hostname: u.hostname,
        port: u.port || 443,
        path: u.pathname + u.search,
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          'content-length': Buffer.byteLength(body),
          authorization: `Basic ${auth}`
        },
        timeout: timeoutMs
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({ statusCode: res.statusCode || 0, body: Buffer.concat(chunks).toString('utf8') });
        });
      }
    );
    req.on('timeout', () => {
      req.destroy();
      reject(Object.assign(new Error('NOTIFY_TIMEOUT'), { code: 'NOTIFY_TIMEOUT' }));
    });
    req.on('error', (e) => reject(Object.assign(e, { code: e.code || 'NOTIFY_NETWORK_ERROR' })));
    req.write(body);
    req.end();
  });
}


function postForm(urlString, form, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(urlString); } catch {
      return reject(Object.assign(new Error('NOTIFY_URL_INVALID'), { code: 'NOTIFY_URL_INVALID' }));
    }
    if (u.protocol !== 'https:') {
      return reject(Object.assign(new Error('NOTIFY_HTTPS_REQUIRED'), { code: 'NOTIFY_HTTPS_REQUIRED' }));
    }
    const body = new URLSearchParams(form).toString();
    const req = https.request({
      protocol: u.protocol, hostname: u.hostname, port: u.port || 443,
      path: u.pathname + u.search, method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', 'content-length': Buffer.byteLength(body) },
      timeout: timeoutMs
    }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({ statusCode: res.statusCode || 0, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('timeout', () => { req.destroy(); reject(Object.assign(new Error('NOTIFY_TIMEOUT'), { code: 'NOTIFY_TIMEOUT' })); });
    req.on('error', error => reject(Object.assign(error, { code: error.code || 'NOTIFY_NETWORK_ERROR' })));
    req.write(body);
    req.end();
  });
}

function validateEmailHeaders(headers) {
  if (headers == null) return [];
  if (typeof headers !== 'object' || Array.isArray(headers)) {
    const err = new Error('EMAIL_HEADERS_INVALID'); err.code = 'EMAIL_HEADERS_INVALID'; throw err;
  }
  const allowed = new Set(['list-unsubscribe', 'list-unsubscribe-post', 'precedence']);
  return Object.entries(headers).map(([name, value]) => {
    const key = String(name);
    const val = String(value);
    if (!/^[A-Za-z0-9-]{1,78}$/.test(key) || !allowed.has(key.toLowerCase()) ||
        /[\r\n]/.test(val) || val.length > 2000) {
      const err = new Error('EMAIL_HEADERS_INVALID'); err.code = 'EMAIL_HEADERS_INVALID'; throw err;
    }
    return [key, val];
  });
}

function encodeMimeHeader(value) {
  return '=?UTF-8?B?' + Buffer.from(String(value || ''), 'utf8').toString('base64') + '?=';
}

function encodeBase64Url(value) {
  return Buffer.from(value, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function sendGmailEmail({ to, subject, text, headers }, cfg = {}) {
  const clientId = cfg.clientId || env('OPSC_NOTIFY_GMAIL_CLIENT_ID');
  const clientSecret = cfg.clientSecret || env('OPSC_NOTIFY_GMAIL_CLIENT_SECRET');
  const refreshToken = cfg.refreshToken || env('OPSC_NOTIFY_GMAIL_REFRESH_TOKEN');
  const from = cfg.from || env('OPSC_NOTIFY_EMAIL_FROM');
  const recipient = String(to || '').trim();
  const sender = String(from || '').trim();
  const addressPattern = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/;
  if (!clientId || !clientSecret || !refreshToken || !sender) {
    const err = new Error('EMAIL_PROVIDER_CREDENTIALS_MISSING'); err.code = 'EMAIL_PROVIDER_CREDENTIALS_MISSING'; throw err;
  }
  if (!addressPattern.test(recipient) || !addressPattern.test(sender) || /[\r\n]/.test(recipient) || /[\r\n]/.test(sender) || /[\r\n]/.test(String(subject || ''))) {
    const err = new Error('EMAIL_ADDRESS_INVALID'); err.code = 'EMAIL_ADDRESS_INVALID'; throw err;
  }
  const safeHeaders = validateEmailHeaders(headers);
  const tokenResponse = await postForm('https://oauth2.googleapis.com/token', {
    client_id: clientId, client_secret: clientSecret,
    refresh_token: refreshToken, grant_type: 'refresh_token'
  });
  let tokenPayload;
  try { tokenPayload = JSON.parse(tokenResponse.body || '{}'); } catch { tokenPayload = {}; }
  if (tokenResponse.statusCode < 200 || tokenResponse.statusCode >= 300 || !tokenPayload.access_token) {
    const err = new Error('GMAIL_OAUTH_TOKEN_REJECTED'); err.code = 'GMAIL_OAUTH_TOKEN_REJECTED';
    err.details = { statusCode: tokenResponse.statusCode, providerError: String(tokenPayload.error || '').slice(0, 80) };
    throw err;
  }
  const bodyBase64 = Buffer.from(String(text || ''), 'utf8').toString('base64');
  const bodyLines = bodyBase64.match(/.{1,76}/g) || [''];
  const mime = [
    'From: ' + sender,
    'To: ' + recipient,
    'Subject: ' + encodeMimeHeader(String(subject || '(no subject)').slice(0, 998)),
    ...safeHeaders.map(([name, value]) => name + ': ' + value),
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64', '',
    bodyLines.join('\r\n')
  ].join('\r\n');
  const sendResponse = await postJson(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    { authorization: 'Bearer ' + tokenPayload.access_token },
    { raw: encodeBase64Url(mime) }
  );
  if (sendResponse.statusCode >= 200 && sendResponse.statusCode < 300) {
    let payload = {};
    try { payload = JSON.parse(sendResponse.body || '{}'); } catch {}
    return { provider: 'gmail', status: 'accepted', statusCode: sendResponse.statusCode, messageId: payload.id || null };
  }
  const err = new Error('GMAIL_SEND_REJECTED:' + sendResponse.statusCode); err.code = 'GMAIL_SEND_REJECTED';
  err.details = { statusCode: sendResponse.statusCode };
  throw err;
}

async function sendEmail({ to, subject, text, html, headers }, cfg = {}) {
  const validatedHeaders = validateEmailHeaders(headers);
  const extraHeaders = validatedHeaders.length ? Object.fromEntries(validatedHeaders) : null;
  const provider = (cfg.provider || env('OPSC_NOTIFY_EMAIL_PROVIDER', 'none')).toLowerCase();
  if (provider === 'none' || provider === '') {
    const err = new Error('EMAIL_PROVIDER_NOT_CONFIGURED');
    err.code = 'EMAIL_PROVIDER_NOT_CONFIGURED';
    throw err;
  }
  const apiKey = cfg.apiKey || env('OPSC_NOTIFY_EMAIL_API_KEY') || (provider === 'resend' ? env('RESEND_API_KEY') : '');
  const from = cfg.from || env('OPSC_NOTIFY_EMAIL_FROM');
  if (provider === 'gmail') return sendGmailEmail({ to, subject, text, headers }, cfg);
  if (!apiKey || !from) {
    const err = new Error('EMAIL_PROVIDER_CREDENTIALS_MISSING');
    err.code = 'EMAIL_PROVIDER_CREDENTIALS_MISSING';
    throw err;
  }
  if (provider === 'resend') {
    const r = await postJson(
      'https://api.resend.com/emails',
      { authorization: `Bearer ${apiKey}` },
      {
        from,
        to: [to],
        subject: subject || '(no subject)',
        text: text || '',
        ...(html ? { html } : {}),
        ...(extraHeaders ? { headers: extraHeaders } : {})
      }
    );
    if (r.statusCode >= 200 && r.statusCode < 300) {
      let providerMessageId = '';
      try {
        const response = JSON.parse(r.body || '{}');
        if (response && typeof response.id === 'string') providerMessageId = response.id;
      } catch {}
      return { provider: 'resend', status: 'accepted', statusCode: r.statusCode, id: providerMessageId };
    }
    const err = new Error(`EMAIL_PROVIDER_REJECTED:${r.statusCode}`);
    err.code = 'EMAIL_PROVIDER_REJECTED';
    err.details = { statusCode: r.statusCode, body: r.body.slice(0, 500) };
    throw err;
  }
  if (provider === 'sendgrid') {
    const r = await postJson(
      'https://api.sendgrid.com/v3/mail/send',
      { authorization: `Bearer ${apiKey}` },
      {
        personalizations: [{ to: [{ email: to }] }],
        from: { email: from },
        subject: subject || '(no subject)',
        content: [{ type: 'text/plain', value: text || '' }].concat(
          html ? [{ type: 'text/html', value: html }] : []
        ),
        ...(extraHeaders ? { headers: extraHeaders } : {})
      }
    );
    if (r.statusCode >= 200 && r.statusCode < 300) {
      return { provider: 'sendgrid', status: 'accepted', statusCode: r.statusCode };
    }
    const err = new Error(`EMAIL_PROVIDER_REJECTED:${r.statusCode}`);
    err.code = 'EMAIL_PROVIDER_REJECTED';
    err.details = { statusCode: r.statusCode, body: r.body.slice(0, 500) };
    throw err;
  }
  if (provider === 'mailgun') {
    const domain = cfg.domain || env('OPSC_NOTIFY_EMAIL_MAILGUN_DOMAIN');
    if (!domain) {
      const err = new Error('EMAIL_PROVIDER_CREDENTIALS_MISSING');
      err.code = 'EMAIL_PROVIDER_CREDENTIALS_MISSING';
      throw err;
    }
    const r = await postFormBasic(
      `https://api.mailgun.net/v3/${domain}/messages`,
      'api',
      apiKey,
      { from, to, subject: subject || '(no subject)', text: text || '', ...(extraHeaders ? Object.fromEntries(Object.entries(extraHeaders).map(([k, v]) => ['h:' + k, v])) : {}) }
    );
    if (r.statusCode >= 200 && r.statusCode < 300) {
      return { provider: 'mailgun', status: 'accepted', statusCode: r.statusCode };
    }
    const err = new Error(`EMAIL_PROVIDER_REJECTED:${r.statusCode}`);
    err.code = 'EMAIL_PROVIDER_REJECTED';
    throw err;
  }
  const err = new Error(`EMAIL_PROVIDER_UNSUPPORTED:${provider}`);
  err.code = 'EMAIL_PROVIDER_UNSUPPORTED';
  throw err;
}

async function sendSms({ to, body }, cfg = {}) {
  const provider = (cfg.provider || env('OPSC_NOTIFY_SMS_PROVIDER', 'none')).toLowerCase();
  if (provider === 'none' || provider === '') {
    const err = new Error('SMS_PROVIDER_NOT_CONFIGURED');
    err.code = 'SMS_PROVIDER_NOT_CONFIGURED';
    throw err;
  }
  if (provider !== 'twilio') {
    const err = new Error(`SMS_PROVIDER_UNSUPPORTED:${provider}`);
    err.code = 'SMS_PROVIDER_UNSUPPORTED';
    throw err;
  }
  const sid = cfg.accountSid || env('OPSC_NOTIFY_SMS_ACCOUNT_SID');
  const token = cfg.authToken || env('OPSC_NOTIFY_SMS_AUTH_TOKEN');
  const from = cfg.from || env('OPSC_NOTIFY_SMS_FROM');
  if (!sid || !token || !from) {
    const err = new Error('SMS_PROVIDER_CREDENTIALS_MISSING');
    err.code = 'SMS_PROVIDER_CREDENTIALS_MISSING';
    throw err;
  }
  const r = await postFormBasic(
    `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
    sid,
    token,
    { To: to, From: from, Body: body || '' }
  );
  if (r.statusCode >= 200 && r.statusCode < 300) {
    return { provider: 'twilio', status: 'accepted', statusCode: r.statusCode };
  }
  const err = new Error(`SMS_PROVIDER_REJECTED:${r.statusCode}`);
  err.code = 'SMS_PROVIDER_REJECTED';
  throw err;
}

async function sendWhatsApp({ to, body }, cfg = {}) {
  const provider = (cfg.provider || env('OPSC_NOTIFY_WHATSAPP_PROVIDER', 'none')).toLowerCase();
  if (provider === 'none' || provider === '') {
    const err = new Error('WHATSAPP_PROVIDER_NOT_CONFIGURED');
    err.code = 'WHATSAPP_PROVIDER_NOT_CONFIGURED';
    throw err;
  }
  if (provider !== 'twilio') {
    const err = new Error(`WHATSAPP_PROVIDER_UNSUPPORTED:${provider}`);
    err.code = 'WHATSAPP_PROVIDER_UNSUPPORTED';
    throw err;
  }
  const sid = cfg.accountSid || env('OPSC_NOTIFY_SMS_ACCOUNT_SID') || env('OPSC_NOTIFY_WHATSAPP_ACCOUNT_SID');
  const token = cfg.authToken || env('OPSC_NOTIFY_SMS_AUTH_TOKEN') || env('OPSC_NOTIFY_WHATSAPP_AUTH_TOKEN');
  const from = cfg.from || env('OPSC_NOTIFY_WHATSAPP_FROM');
  if (!sid || !token || !from) {
    const err = new Error('WHATSAPP_PROVIDER_CREDENTIALS_MISSING');
    err.code = 'WHATSAPP_PROVIDER_CREDENTIALS_MISSING';
    throw err;
  }
  const toAddr = String(to).startsWith('whatsapp:') ? to : `whatsapp:${to}`;
  const fromAddr = String(from).startsWith('whatsapp:') ? from : `whatsapp:${from}`;
  const r = await postFormBasic(
    `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
    sid,
    token,
    { To: toAddr, From: fromAddr, Body: body || '' }
  );
  if (r.statusCode >= 200 && r.statusCode < 300) {
    return { provider: 'twilio', status: 'accepted', statusCode: r.statusCode, channel: 'whatsapp' };
  }
  const err = new Error(`WHATSAPP_PROVIDER_REJECTED:${r.statusCode}`);
  err.code = 'WHATSAPP_PROVIDER_REJECTED';
  throw err;
}

function providerStatus(source = process.env) {
  const read = (name, fallback = '') => {
    const value = source[name];
    return value == null || String(value).trim() === '' ? fallback : String(value).trim();
  };
  const emailProvider = read('OPSC_NOTIFY_EMAIL_PROVIDER', 'none').toLowerCase();
  const emailApiKey = read('OPSC_NOTIFY_EMAIL_API_KEY', emailProvider === 'resend' ? read('RESEND_API_KEY') : '');
  const emailFrom = read('OPSC_NOTIFY_EMAIL_FROM');
  const mailgunDomain = read('OPSC_NOTIFY_EMAIL_MAILGUN_DOMAIN');
  const emailSupported = ['resend', 'sendgrid', 'mailgun', 'gmail'].includes(emailProvider);
  const gmailCredentials = Boolean(read('OPSC_NOTIFY_GMAIL_CLIENT_ID') && read('OPSC_NOTIFY_GMAIL_CLIENT_SECRET') && read('OPSC_NOTIFY_GMAIL_REFRESH_TOKEN') && emailFrom);
  const emailCredentials = emailProvider === 'gmail' ? gmailCredentials : Boolean(emailApiKey && emailFrom && (emailProvider !== 'mailgun' || mailgunDomain));

  const smsProvider = read('OPSC_NOTIFY_SMS_PROVIDER', 'none').toLowerCase();
  const smsConfigured = smsProvider === 'twilio' &&
    Boolean(read('OPSC_NOTIFY_SMS_ACCOUNT_SID') && read('OPSC_NOTIFY_SMS_AUTH_TOKEN') && read('OPSC_NOTIFY_SMS_FROM'));

  const whatsappProvider = read('OPSC_NOTIFY_WHATSAPP_PROVIDER', 'none').toLowerCase();
  const whatsappSid = read('OPSC_NOTIFY_SMS_ACCOUNT_SID') || read('OPSC_NOTIFY_WHATSAPP_ACCOUNT_SID');
  const whatsappToken = read('OPSC_NOTIFY_SMS_AUTH_TOKEN') || read('OPSC_NOTIFY_WHATSAPP_AUTH_TOKEN');
  const whatsappConfigured = whatsappProvider === 'twilio' &&
    Boolean(whatsappSid && whatsappToken && read('OPSC_NOTIFY_WHATSAPP_FROM'));

  const emailConfigured = emailSupported && emailCredentials;
  return {
    schemaVersion: 'opscore.notification-adapters.v2',
    email: {
      provider: emailProvider,
      configured: emailConfigured,
      readiness: emailConfigured ? 'credentials_present_connectivity_unverified' :
        emailProvider === 'none' ? 'not_configured' :
          !emailSupported ? 'provider_unsupported' : 'credentials_missing'
    },
    sms: {
      provider: smsProvider,
      configured: smsConfigured,
      readiness: smsConfigured ? 'credentials_present_connectivity_unverified' :
        smsProvider === 'none' ? 'not_configured' :
          smsProvider !== 'twilio' ? 'provider_unsupported' : 'credentials_missing'
    },
    whatsapp: {
      provider: whatsappProvider,
      configured: whatsappConfigured,
      readiness: whatsappConfigured ? 'credentials_present_connectivity_unverified' :
        whatsappProvider === 'none' ? 'not_configured' :
          whatsappProvider !== 'twilio' ? 'provider_unsupported' : 'credentials_missing'
    },
    note: 'Credentials-present means configuration only. Connectivity, sender approval, webhook verification and end-to-end delivery require separate live acceptance; no delivery is claimed here.'
  };
}

module.exports = {
  sendEmail,
  sendSms,
  sendWhatsApp,
  providerStatus
};
