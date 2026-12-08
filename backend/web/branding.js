(function () {
  'use strict';

  const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
  const HEX = /^#[0-9a-fA-F]{6}$/;
  const LOGO_PATH = /^\/(?!\/)[A-Za-z0-9_./-]{1,180}$/;

  function normalize(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        value.schemaVersion !== 'opscore.branding.v1') return null;
    if (typeof value.platformName !== 'string' || !value.platformName.trim() ||
        value.platformName.length > 64 || !HEX.test(value.primaryColor || '') ||
        !LOGO_PATH.test(value.logoPath || '') || value.logoPath.includes('..') ||
        value.logoPath.includes('\\')) return null;
    if (typeof value.tagline !== 'string' || value.tagline.length > 120 ||
        typeof value.welcomeText !== 'string' || value.welcomeText.length > 240 ||
        typeof value.supportEmail !== 'string' || typeof value.supportUrl !== 'string') return null;
    if (value.supportEmail && (value.supportEmail.length > 254 || !EMAIL.test(value.supportEmail))) return null;
    if (value.supportUrl) {
      let url;
      try { url = new URL(value.supportUrl); } catch { return null; }
      if (url.protocol !== 'https:' || url.username || url.password || url.hash) return null;
    }
    return value;
  }

  function setText(selector, value) {
    document.querySelectorAll(selector).forEach(node => { node.textContent = value; });
  }

  async function apply() {
    try {
      const response = await window.fetch('/api/health', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { accept: 'application/json' }
      });
      if (!response || !response.ok) return false;
      const payload = await response.json();
      const branding = normalize(payload && payload.branding);
      if (!branding) return false;

      setText('[data-branding-platform]', branding.platformName);
      setText('[data-branding-tagline]', branding.tagline);
      setText('[data-branding-welcome]', branding.welcomeText);
      setText('[data-branding-footer]', branding.platformName + ' · Operational Command Platform');
      document.title = branding.platformName +
        (document.body && document.body.dataset.brandingPage === 'portal'
          ? ' Customer Portal'
          : ' — Command Fabric');

      document.documentElement.style.setProperty('--cy', branding.primaryColor);
      const theme = document.querySelector('meta[name="theme-color"]');
      if (theme) theme.setAttribute('content', branding.primaryColor);

      const favicon = document.querySelector('[data-branding-favicon]');
      if (favicon) favicon.setAttribute('href', branding.logoPath);
      document.querySelectorAll('[data-branding-logo]').forEach(node => {
        node.classList.add('mark--custom');
        node.style.backgroundImage = 'url("' + branding.logoPath + '")';
      });

      const support = document.querySelector('[data-branding-support]');
      if (support) {
        if (branding.supportUrl || branding.supportEmail) {
          const [localPart, domainPart] = branding.supportEmail.split('@');
          support.href = branding.supportUrl || ('mailto:' + encodeURIComponent(localPart) + '@' + encodeURIComponent(domainPart));
          support.hidden = false;
          support.rel = branding.supportUrl ? 'noopener noreferrer' : '';
        } else {
          support.removeAttribute('href');
          support.hidden = true;
        }
      }
      return true;
    } catch {
      // The static OpsCore labels remain a safe fallback when branding is unavailable.
      return false;
    }
  }

  window.OpsCoreBrandingReady = apply();
})();
