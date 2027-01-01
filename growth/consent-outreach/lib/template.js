'use strict';
// Wraps the shared renderer so a message without an unsubscribe link can never pass.
const { renderTemplate, escapeHtml, buildMessage } = require('./resend');

function renderEmail(template, vars) {
  const base = { company: vars.company || '', unsubscribe_url: vars.unsubscribe_url, reason_date: vars.reason_date || '', sender_name: vars.sender_name || 'Yaman Mohamed', sender_address: vars.sender_address || '', site_url: vars.site_url || '' };
  const html = renderTemplate(template.html, base);
  const text = renderTemplate(template.text, base);
  if (!String(html).includes(base.unsubscribe_url) || !String(text).includes(base.unsubscribe_url)) {
    throw Object.assign(new Error('RENDER_MISSING_UNSUBSCRIBE_URL'), { code: 'RENDER_MISSING_UNSUBSCRIBE_URL' });
  }
  return { subject: renderTemplate(template.subject, base), html, text };
}

function renderEscaped(template, vars) {
  const safe = {};
  for (const [k, v] of Object.entries(vars)) safe[k] = escapeHtml(v);
  const out = renderEmail(template, safe);
  return out;
}

module.exports = { renderEmail, renderEscaped, buildMessage };
