(function () {
  async function otpConfig() {
    try {
      const r = await fetch('/api/v1/auth/otp/config', { credentials: 'same-origin' });
      return r.ok ? r.json() : { enabled: false };
    } catch { return { enabled: false }; }
  }
  function show(el, on) { if (el) el.hidden = !on; }
  document.addEventListener('DOMContentLoaded', async () => {
    const cfg = await otpConfig();
    const box = document.getElementById('otpLogin');
    if (!box || !cfg.enabled) return;
    box.hidden = false;
    const status = document.getElementById('otpStatus');
    const requestBtn = document.getElementById('otpRequestBtn');
    const verifyBtn = document.getElementById('otpVerifyBtn');
    const codeField = document.getElementById('otpCodeField');
    requestBtn && requestBtn.addEventListener('click', async () => {
      status.textContent = 'Sending code…';
      const emailInput = document.getElementById('otpEmail');
      if (!emailInput.reportValidity()) return;
      const email = emailInput.value.trim();
      try {
        const r = await fetch('/api/v1/auth/otp/request', {
          method: 'POST', credentials: 'same-origin',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ email })
        });
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error((body.error && body.error.code) || 'REQUEST_FAILED');
        status.textContent = 'If an account exists for that email, a code was sent. Enter it below.';
        show(codeField, true); show(verifyBtn, true);
      } catch (e) {
        const code = String(e && e.message || '').replace(/[^A-Z0-9_]/g, '').slice(0, 64);
        const messages = {
          OTP_EMAIL_DELIVERY_FAILED: 'The email provider could not deliver the sign-in code. Contact the OpsCore owner.',
          OTP_SERVER_CONFIGURATION_REQUIRED: 'Email sign-in is temporarily unavailable because server configuration is incomplete.',
          OTP_RESEND_RATE_LIMITED: 'A code was requested recently. Wait one minute before trying again.',
          OTP_RATE_LIMITED: 'Too many code requests. Wait before trying again.',
          OIDC_LOCAL_LOGIN_FORBIDDEN: 'Use one of the configured identity providers to sign in.'
        };
        status.textContent = messages[code] || ('Could not send a code. Reference: ' + (code || 'REQUEST_FAILED'));
      }
    });
    verifyBtn && verifyBtn.addEventListener('click', async () => {
      status.textContent = 'Verifying…';
      const email = document.getElementById('otpEmail').value;
      const code = document.getElementById('otpCode').value;
      try {
        const r = await fetch('/api/v1/auth/otp/verify', {
          method: 'POST', credentials: 'same-origin',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ email, code })
        });
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error((body.error && body.error.code) || 'VERIFY_FAILED');
        status.textContent = 'Signed in.';
        location.reload();
      } catch (e) {
        status.textContent = 'Sign-in failed. Check the code and try again.';
      }
    });
  });
})();
