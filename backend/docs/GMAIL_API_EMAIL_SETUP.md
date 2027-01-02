# Gmail API email provider setup

This adapter allows OpsCore's existing notification email interface to send a single message through the Gmail API using a Google OAuth refresh token. A consumer Gmail account can be used; a paid mailbox subscription is not required. Google Cloud OAuth configuration and explicit account consent are still required.

## Required server-side environment

Set these values only in the server's secret/environment manager. Never put them in browser code, repository files, client-visible settings, or logs.

- \`OPSC_NOTIFY_EMAIL_PROVIDER=gmail\`
- \`OPSC_NOTIFY_EMAIL_FROM=owner@gmail.com\` (must be the connected Gmail account or an approved sender alias)
- \`OPSC_NOTIFY_GMAIL_CLIENT_ID=...\`
- \`OPSC_NOTIFY_GMAIL_CLIENT_SECRET=...\`
- \`OPSC_NOTIFY_GMAIL_REFRESH_TOKEN=...\`

The adapter exchanges the refresh token at Google's OAuth token endpoint and calls \`users.messages.send\`. It requires the narrow \`https://www.googleapis.com/auth/gmail.send\` scope. It does not implement the OAuth consent screen or token acquisition flow.

## One-time Google setup

1. Create or select a Google Cloud project controlled by the account owner.
2. Enable the Gmail API.
3. Configure the OAuth consent screen and the app's authorized users / publishing state.
4. Create an OAuth client with the correct web application redirect URI for the environment where consent will occur.
5. Complete Google's authorization-code flow with offline access and the \`gmail.send\` scope. Obtain a refresh token only after the account owner explicitly consents.
6. Store the client secret and refresh token as server-side secrets in the chosen environment. Never paste them into GitHub issues, chat, source files, or browser storage.
7. Set \`OPSC_NOTIFY_EMAIL_PROVIDER=gmail\` and the sender address, then verify provider readiness and perform one owner-approved test message to an address controlled by the owner.

Google may require app verification or restrict test-user access depending on the OAuth consent-screen configuration and account type. A refresh token may be revoked or expire; handle token errors as delivery failures and require reconnection.

## Safety boundaries

- This provider does not discover recipients, scrape directories, or authorize unsolicited marketing.
- The caller must enforce an approved recipient / lawful basis and record the human review decision before sending.
- No bulk send is enabled by this adapter. Use a consent-checked campaign queue and provider rate limits for any future campaign workflow.
- A successful Gmail API response means Google accepted the message for processing; it does not prove inbox delivery or reading.
- Do not use the user's personal Gmail password or app password. OAuth tokens are the only supported authentication path.
- No OAuth credentials are included in this branch. Until the owner configures the required secrets and grants consent, live Gmail sending remains unavailable.

## Current scope

The adapter supports plain-text messages through Gmail API and reports an accepted provider response. HTML multipart composition, Gmail mailbox reading, OAuth callback UI, token revocation UI, and end-to-end delivery evidence are not included.
