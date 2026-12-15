'use strict';
function normalizeAssetScanCode(value) {
  if (typeof value !== 'string') return null;
  const code = value.trim();
  if (!code || code.length > 128 || /[\u0000-\u001f\u007f]/.test(code)) return null;
  if (/^https?:\/\//i.test(code) || /^[{[]/.test(code)) return null;
  return code;
}
module.exports = { normalizeAssetScanCode };
