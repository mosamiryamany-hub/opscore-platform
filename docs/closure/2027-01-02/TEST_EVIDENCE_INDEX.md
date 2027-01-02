# TEST EVIDENCE INDEX — 2027-01-02
- PR #1372 head eff9d94b: 45 checks — 40 success / 5 failure (vercel-contract-verify, SonarCloud, verify, vercel-source-verify, Production Hold 16)
- PR #1373 head 5c24d920: 44 checks — 38 success / 6 failure (نفس الخمسة + واحدة إضافية)
- PR #1374 head 80c5586a: 44 checks — 42 success / 2 failure (SonarCloud, browser-a11y)
- PR #1343/822694d: 13 checks snapshot queued عند الدفع (سابقة)
- PR #1259/f6bf894: 9/9 success (CodeQL×3, operational-acceptance, closure-gates, …)
- Live production probes: /api/health 200, /api/status 401, otp/request accepted, otp/verify 401/429
- Resend delivery: message id 01a2aa2b-52b2-73f6-b88b-ca80eea0f95e + screenshot المالك
- Local suites (this session, 822694d tree): commerce-store 8/8, store-locale 6/6, surface-parity 11/11, portal-http 3/3, portal-stripe-csp 1/1, CC restored 9/9 و7/7
