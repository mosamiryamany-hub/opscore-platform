(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const loginPanel = $('loginPanel');
  const controlPlane = $('controlPlane');
  const authState = $('authState');
  const identityLabel = $('identityLabel');
  const loginMessage = $('loginMessage');
  const controlPlaneMessage = $('controlPlaneMessage');
  let snapshot = null;
  let identity = null;

  async function request(path, options = {}) {
    const headers = { ...(options.body ? { 'content-type': 'application/json' } : {}), ...(options.headers || {}) };
    const response = await fetch(path, {
      ...options,
      headers,
      credentials: 'same-origin',
      cache: 'no-store'
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const message = data && (data.error && (data.error.code || data.error.message) || data.message);
      const error = new Error(message || ('HTTP_' + response.status));
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  function setMessage(node, message, kind = '') {
    node.textContent = message || '';
    node.className = 'statusline' + (kind ? ' ' + kind : '');
  }
  function node(tag, className, text) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (text !== undefined && text !== null) item.textContent = String(text);
    return item;
  }
  function metric(id, value) { $(id).textContent = value === undefined || value === null || value === '' ? '—' : String(value); }
  function pillFor(severity) {
    const s = String(severity || '').toLowerCase();
    return 'pill' + (s === 'critical' || s === 'high' ? ' bad' : s === 'medium' || s === 'watch' ? ' warn' : s === 'nominal' || s === 'low' ? ' good' : '');
  }
  function renderList(target, rows, emptyText, kind) {
    target.replaceChildren();
    if (!rows.length) {
      target.append(node('div', 'item muted', emptyText));
      return;
    }
    rows.forEach((row) => {
      const card = node('article', 'item');
      const top = node('div', 'itemtop');
      const title = node('strong', '', kind === 'flag' ? row.flag_key : row.code || 'Signal');
      top.append(title);
      if (kind === 'flag') {
        top.append(node('span', row.enabled ? 'pill good' : 'pill', row.enabled ? 'ENABLED' : 'DISABLED'));
      } else {
        top.append(node('span', pillFor(row.severity), row.severity || 'info'));
      }
      card.append(top);
      if (kind === 'flag') {
        card.append(node('p', '', row.reason || 'No reason recorded'));
      } else {
        card.append(node('p', '', row.action || 'Review source evidence and determine the next action.'));
        card.append(node('p', 'small', 'Count: ' + String(row.count ?? '—')));
      }
      target.append(card);
    });
  }

  function renderSnapshot(data) {
    snapshot = data;
    const safe = data.safeMode || {};
    const anomalies = Array.isArray(data.anomalies) ? data.anomalies : [];
    const flags = Array.isArray(data.featureFlags) ? data.featureFlags : [];
    metric('cpStatus', String(data.status || 'unknown').toUpperCase());
    metric('cpSafeMode', safe.enabled ? 'ACTIVE' : 'CLEAR');
    $('cpSafeMode').style.color = safe.enabled ? 'var(--red)' : 'var(--green)';
    metric('cpSafeModeReason', safe.reason || (safe.enabled ? 'Safe Mode is enabled' : 'No active reason'));
    metric('cpAnomalyCount', anomalies.length);
    const rate = Number(data.runtime && data.runtime.errorRate);
    metric('cpErrorRate', Number.isFinite(rate) ? (rate * 100).toFixed(2) + '%' : '—');
    metric('cpRuntimeSummary', String((data.runtime && data.runtime.errors) ?? 0) + ' errors / ' + String((data.runtime && data.runtime.requests) ?? 0) + ' requests');
    metric('cpHash', data.resultSha256 || '—');
    metric('cpEvaluatedAt', data.evaluatedAt ? new Date(data.evaluatedAt).toLocaleString() : '—');
    metric('cpOpenWork', data.twin && data.twin.openStatusCount);
    metric('cpOutboxFailed', data.outbox && data.outbox.failed);
    $('governanceNote').textContent = 'Automatic remediation: ' + String(data.governance && data.governance.automaticRemediation) + ' · Human approval required: ' + String(data.governance && data.governance.humanApprovalRequired) + ' · Tenant scoped: ' + String(data.governance && data.governance.tenantScoped);
    renderList($('cpAnomalyList'), anomalies, 'No active signals were returned by the snapshot.', 'anomaly');
    renderList($('cpFlagsList'), flags, 'No organization feature flags are configured.', 'flag');
    $('toggleSafeMode').textContent = safe.enabled ? 'Clear Safe Mode' : 'Activate Safe Mode';
    $('toggleSafeMode').classList.toggle('danger', !safe.enabled);
    const admin = identity && (identity.role === 'owner' || identity.role === 'admin');
    $('toggleSafeMode').disabled = !admin;
    $('downloadRecovery').disabled = !admin;
    controlPlaneMessage.textContent = 'Snapshot refreshed from the authenticated API.';
  }

  async function refreshSnapshot() {
    controlPlane.setAttribute('aria-busy', 'true');
    setMessage(controlPlaneMessage, 'Requesting a fresh tenant-scoped snapshot…');
    try {
      const data = await request('/api/v1/control-plane');
      renderSnapshot(data);
      setMessage(controlPlaneMessage, 'Snapshot refreshed from the authenticated API.', 'success');
    } catch (error) {
      setMessage(controlPlaneMessage, 'Snapshot unavailable: ' + error.message, 'error');
      if (error.status === 401) showLogin('Session expired. Sign in again.');
    } finally {
      controlPlane.setAttribute('aria-busy', 'false');
    }
  }

  function showLogin(message = '') {
    identity = null;
    loginPanel.hidden = false;
    controlPlane.hidden = true;
    authState.textContent = 'Authentication required';
    identityLabel.textContent = 'No authenticated organization';
    if (message) setMessage(loginMessage, message, 'error');
  }

  async function establishSession() {
    authState.textContent = 'Checking authenticated session…';
    try {
      identity = await request('/api/v1/me');
      loginPanel.hidden = true;
      controlPlane.hidden = false;
      authState.textContent = 'Authenticated session';
      identityLabel.textContent = (identity.organization && identity.organization.name || 'Organization') + ' · ' + (identity.user && identity.user.email || 'User') + ' · ' + (identity.role || 'role unknown');
      const admin = identity.role === 'owner' || identity.role === 'admin';
      $('toggleSafeMode').disabled = !admin;
      $('downloadRecovery').disabled = !admin;
      if (!admin) setMessage(controlPlaneMessage, 'Read access available. Safe Mode and recovery export require the owner or admin role.');
      await refreshSnapshot();
    } catch (error) {
      showLogin(error.status && error.status !== 401 ? 'Session check failed: ' + error.message : 'Sign in to access organization-scoped controls.');
    }
  }



  const otpPanel = $('otpLogin');
  const otpStatus = $('otpStatus');
  async function otpConfig() {
    const response = await request('/api/v1/auth/otp/config');
    if (!response || typeof response.enabled !== 'boolean') throw new Error('OTP_CONFIG_RESPONSE_INVALID');
    return response;
  }
  function setOtpStatus(message, kind = '') {
    if (!otpStatus) return;
    otpStatus.textContent = message || '';
    otpStatus.className = 'muted small' + (kind === 'error' ? ' error' : kind === 'success' ? ' success' : '');
  }
  async function initializeOtp() {
    if (!otpPanel) return 'missing';
    try {
      const config = await otpConfig();
      if (!config.enabled) {
        otpPanel.hidden = true;
        return 'disabled';
      }
      otpPanel.hidden = false;
      setOtpStatus('', '');
      return config.mode || 'enabled';
    } catch (error) {
      otpPanel.hidden = true;
      return 'unavailable';
    }
  }
  if ($('otpRequestBtn')) {
    $('otpRequestBtn').addEventListener('click', async () => {
      const email = ($('otpEmail') && $('otpEmail').value || '').trim();
      if (!email) { setOtpStatus('Enter a work email address.', 'error'); return; }
      $('otpRequestBtn').disabled = true;
      setOtpStatus('Sending one-time code…');
      try {
        await request('/api/v1/auth/otp/request', { method: 'POST', body: JSON.stringify({ email }) });
        if ($('otpCodeField')) $('otpCodeField').hidden = false;
        if ($('otpVerifyBtn')) $('otpVerifyBtn').hidden = false;
        setOtpStatus('If this email is registered, a code was sent. Enter it below within 10 minutes.', 'success');
      } catch (error) {
        setOtpStatus('Could not send code: ' + error.message, 'error');
      } finally {
        $('otpRequestBtn').disabled = false;
      }
    });
  }
  if ($('otpVerifyBtn')) {
    $('otpVerifyBtn').addEventListener('click', async () => {
      const email = ($('otpEmail') && $('otpEmail').value || '').trim();
      const code = ($('otpCode') && $('otpCode').value || '').trim();
      if (!email || !code) { setOtpStatus('Email and verification code are required.', 'error'); return; }
      $('otpVerifyBtn').disabled = true;
      setOtpStatus('Verifying code…');
      try {
        await request('/api/v1/auth/otp/verify', { method: 'POST', body: JSON.stringify({ email, code }) });
        if ($('otpCode')) $('otpCode').value = '';
        setOtpStatus('Sign-in accepted.', 'success');
        await establishSession();
      } catch (error) {
        setOtpStatus('Verification failed: ' + error.message, 'error');
      } finally {
        $('otpVerifyBtn').disabled = false;
      }
    });
  }

  const oidcProviders = ['google', 'github', 'microsoft', 'apple', 'facebook'];
  const oidcPanel = $('oidcLogin');
  const oidcMessage = $('oidcMessage');
  async function oidcConfig() {
    const response = await request('/api/v1/auth/oidc/config');
    if (!response || typeof response.enabled !== 'boolean') throw new Error('OIDC_CONFIG_RESPONSE_INVALID');
    return response;
  }
  function showOidcUnavailable(message) {
    oidcPanel.hidden = false;
    $('loginForm').hidden = true;
    $('loginTitle').textContent = 'Sign-in temporarily unavailable';
    setMessage(oidcMessage, message, 'error');
  }
  async function startOidcLogin(provider, intent = 'login') {
    if (!oidcProviders.includes(provider) && !(provider === 'email' && intent === 'signup')) return;
    const buttons = Array.from(document.querySelectorAll('[data-oidc-provider]'));
    buttons.forEach((button) => { button.disabled = true; });
    setMessage(oidcMessage, 'Connecting to secure identity provider…');
    try {
      const config = await oidcConfig();
      if (!config.enabled) throw new Error(config.reason || 'OIDC_UNAVAILABLE');
      window.location.assign('/api/v1/auth/oidc/start?provider=' + encodeURIComponent(provider) + '&intent=' + encodeURIComponent(intent));
    } catch (error) {
      setMessage(oidcMessage, 'Single sign-on is unavailable: ' + error.message, 'error');
      buttons.forEach((button) => { button.disabled = false; });
    }
  }
  async function completeOidcCallback() {
    const params = new URLSearchParams(window.location.search);
    const approvalStatus = params.get('sso_status');
    if (approvalStatus === 'owner_approval_required' || approvalStatus === 'owner_approval_pending') {
      history.replaceState(null, '', window.location.pathname + window.location.hash);
      oidcPanel.hidden = false;
      $('loginForm').hidden = true;
      $('loginTitle').textContent = 'Owner approval required';
      setMessage(oidcMessage,
        approvalStatus === 'owner_approval_required'
          ? 'A sign-in approval request was emailed to the OpsCore owner. No session was created. After approval, sign in again with the same provider.'
          : 'The owner has not approved this sign-in yet. Wait for the approval decision, then sign in again with the same provider.',
        'success');
      return false;
    }
    if (approvalStatus === 'access_request_sent') {
      history.replaceState(null, '', window.location.pathname + window.location.hash);
      oidcPanel.hidden = false;
      $('loginForm').hidden = true;
      $('loginTitle').textContent = 'Sign-in request submitted';
      setMessage(oidcMessage, 'Your verified sign-in request was sent to the OpsCore owner for review. No account or access was created automatically.', 'success');
      return false;
    }
    if (!params.has('sso_error')) return false;
    const ssoError = params.get('sso_error') || '';
    history.replaceState(null, '', window.location.pathname + window.location.hash);
    if (ssoError.startsWith('owner_approval_')) {
      oidcPanel.hidden = false;
      $('loginForm').hidden = true;
      $('loginTitle').textContent = 'Sign-in approval could not be completed';
      setMessage(oidcMessage, 'This approval is rejected, expired, already used, or does not match the authenticated identity. Start a new sign-in request if access is still required.', 'error');
      return false;
    }
    throw new Error('SSO_LOGIN_FAILED');
  }
  $('createAccount').addEventListener('click', () => startOidcLogin('email', 'signup'));
  document.querySelectorAll('[data-oidc-provider]').forEach((button) => {
    button.addEventListener('click', () => startOidcLogin(button.dataset.oidcProvider));
  });
  async function initializeOidc() {
    try {
      const config = await oidcConfig();
      const otpMode = await initializeOtp();
      if (config.enabled) {
        // Hybrid / OIDC: password login is forbidden server-side; show SSO + OTP when available.
        oidcPanel.hidden = false;
        $('loginForm').hidden = true;
        $('loginTitle').textContent = 'Sign in to OpsCore';
        setMessage(oidcMessage, otpMode && otpMode !== 'disabled' && otpMode !== 'unavailable' && otpMode !== 'missing'
          ? 'Use single sign-on or the email one-time code below.'
          : '', '');
        return 'oidc';
      }
      if (config.reason === 'AUTH_MODE_OIDC_REQUIRED') {
        // AUTH_MODE=local (or email_otp-only without OIDC): password and/or OTP.
        oidcPanel.hidden = true;
        if (otpMode === 'email_otp') {
          $('loginForm').hidden = true;
        } else {
          $('loginForm').hidden = false;
        }
        $('loginTitle').textContent = 'Sign in to the control plane';
        setMessage(oidcMessage, '', '');
        return 'local';
      }
      // OIDC incomplete: still surface OTP when the server enables it (hybrid recovery path).
      if (otpMode && otpMode !== 'disabled' && otpMode !== 'unavailable' && otpMode !== 'missing') {
        oidcPanel.hidden = true;
        $('loginForm').hidden = true;
        $('loginTitle').textContent = 'Sign in with email code';
        setMessage(oidcMessage, 'Single sign-on is unavailable. Use the one-time email code.', 'error');
        return 'otp-fallback';
      }
      showOidcUnavailable(config.reason === 'OWNER_APPROVAL_EMAIL_NOT_CONFIGURED'
        ? 'Owner approval email is not configured yet. Local password login remains disabled while OIDC mode is selected.'
        : 'Identity configuration is incomplete or unavailable: ' + String(config.reason || 'OIDC_UNAVAILABLE'));
      return 'unavailable';
    } catch (error) {
      const otpMode = await initializeOtp();
      if (otpMode && otpMode !== 'disabled' && otpMode !== 'unavailable' && otpMode !== 'missing') {
        oidcPanel.hidden = true;
        $('loginForm').hidden = true;
        $('loginTitle').textContent = 'Sign in with email code';
        setMessage(oidcMessage, 'Identity provider could not be verified. Use the one-time email code.', 'error');
        return 'otp-fallback';
      }
      showOidcUnavailable('Identity configuration could not be verified. Local password login is disabled until the server confirms local authentication mode. ' + error.message);
      return 'unavailable';
    }
  }
  $('loginForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const submit = $('loginSubmit');
    submit.disabled = true;
    setMessage(loginMessage, 'Signing in…');
    const payload = {
      email: $('loginEmail').value.trim(),
      password: $('loginPassword').value,
      organizationId: $('loginOrganization').value.trim() || undefined
    };
    try {
      await request('/api/v1/auth/login', { method: 'POST', body: JSON.stringify(payload) });
      $('loginPassword').value = '';
      setMessage(loginMessage, 'Sign-in request accepted.', 'success');
      await establishSession();
    } catch (error) {
      if (error.message === 'OIDC_LOCAL_LOGIN_FORBIDDEN') {
        await initializeOidc();
        setMessage(loginMessage, 'Authentication mode changed on the server. Use the sign-in method currently enabled for this organization.', 'error');
      } else {
        setMessage(loginMessage, 'Sign-in failed: ' + error.message, 'error');
      }
    } finally {
      submit.disabled = false;
    }
  });

  $('refreshControlPlane').addEventListener('click', refreshSnapshot);
  $('toggleSafeMode').addEventListener('click', async () => {
    if (!snapshot || !identity || !['owner', 'admin'].includes(identity.role)) return;
    const enabled = !(snapshot.safeMode && snapshot.safeMode.enabled);
    const reason = window.prompt(enabled ? 'Reason to activate Safe Mode:' : 'Reason to clear Safe Mode:');
    if (reason === null) return;
    if (!reason.trim()) {
      setMessage(controlPlaneMessage, 'A non-empty reason is required.', 'error');
      return;
    }
    $('toggleSafeMode').disabled = true;
    try {
      await request('/api/v1/control-plane/safe-mode', {
        method: 'POST',
        body: JSON.stringify({ enabled, reason: reason.trim() })
      });
      setMessage(controlPlaneMessage, enabled ? 'Safe Mode activation recorded.' : 'Safe Mode clearance recorded.', 'success');
      await refreshSnapshot();
    } catch (error) {
      setMessage(controlPlaneMessage, 'Safe Mode change was not confirmed: ' + error.message, 'error');
    } finally {
      $('toggleSafeMode').disabled = !(identity && ['owner', 'admin'].includes(identity.role));
    }
  });

  $('downloadRecovery').addEventListener('click', async () => {
    if (!identity || !['owner', 'admin'].includes(identity.role)) return;
    $('downloadRecovery').disabled = true;
    setMessage(controlPlaneMessage, 'Requesting an admin-authorized recovery bundle…');
    try {
      const bundle = await request('/api/v1/control-plane/recovery-bundle');
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'opscore-recovery-bundle-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setMessage(controlPlaneMessage, 'Recovery bundle downloaded. Verify its SHA-256 before any recovery workflow.', 'success');
    } catch (error) {
      setMessage(controlPlaneMessage, 'Recovery export failed: ' + error.message, 'error');
    } finally {
      $('downloadRecovery').disabled = !(identity && ['owner', 'admin'].includes(identity.role));
    }
  });

  $('logoutControlPlane').addEventListener('click', async () => {
    try { await request('/api/v1/auth/logout', { method: 'POST', body: '{}' }); }
    catch (error) { setMessage(controlPlaneMessage, 'Sign-out could not be confirmed: ' + error.message, 'error'); return; }
    showLogin('Signed out.');
  });

  (async () => {
    try {
      const completed = await completeOidcCallback();
      if (completed) { await establishSession(); return; }
    } catch (error) {
      if (oidcPanel) oidcPanel.hidden = false;
      $('loginForm').hidden = true;
      setMessage(oidcMessage, 'Sign-in was not completed: ' + error.message, 'error');
    }
    await initializeOidc();
    await establishSession();
  })();
})();