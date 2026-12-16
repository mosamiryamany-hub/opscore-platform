'use strict';
function normalizeOperationalScanCode(value) {
  if (typeof value !== 'string') return null;
  const code = value.trim();
  if (!code || code.length > 128 || /[\u0000-\u001f\u007f]/.test(code)) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(code) || code.startsWith('{') || code.startsWith('[')) return null;
  return code;
}
module.exports = { normalizeOperationalScanCode };
