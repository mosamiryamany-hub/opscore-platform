'use strict';
// Deployment-owned repository link configuration for the public proof pages.
// Buyers replace REPO_BASE with their own fork/organization; no seller account
// is hardcoded in page logic. Keep only the origin + owner/repo path here.
(function () {
  var DEFAULT_REPO_BASE = 'https://github.com/your-org/your-repo';
  var configured = typeof window !== 'undefined' && window.OPSCORE_REPO_BASE;
  window.OPSCORE_REPO_URL = (typeof configured === 'string' && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(configured))
    ? configured.replace(/\/$/, '')
    : DEFAULT_REPO_BASE;
})();
