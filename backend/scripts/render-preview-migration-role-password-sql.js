'use strict';

const fs = require('node:fs');

function renderPreviewMigrationRolePasswordSql(connectionUri) {
  if (typeof connectionUri !== 'string' || connectionUri.length === 0) {
    throw new Error('PREVIEW_MIGRATION_URI_REQUIRED');
  }

  let uri;
  try {
    uri = new URL(connectionUri);
  } catch {
    throw new Error('PREVIEW_MIGRATION_URI_INVALID');
  }

  let username;
  try {
    username = decodeURIComponent(uri.username);
  } catch {
    throw new Error('PREVIEW_MIGRATION_ROLE_IDENTITY_INVALID');
  }
  if (uri.protocol !== 'postgresql:' || username !== 'neondb_owner') {
    throw new Error('PREVIEW_MIGRATION_ROLE_IDENTITY_INVALID');
  }

  let password;
  try {
    password = decodeURIComponent(uri.password);
  } catch {
    throw new Error('PREVIEW_MIGRATION_PASSWORD_ENCODING_INVALID');
  }
  if (!password || password.includes('\u0000')) {
    throw new Error('PREVIEW_MIGRATION_PASSWORD_REQUIRED');
  }

  // A generated dollar-quote tag safely preserves all URI-decoded password characters.
  // It is emitted only to stdout so the workflow can pipe it straight into psql.
  let tag = 'opscore_preview_migration_password';
  let suffix = 0;
  while (password.includes(`$${tag}$`)) tag = `opscore_preview_migration_password_${++suffix}`;
  return `ALTER ROLE neondb_owner PASSWORD $${tag}$${password}$${tag}$;\n`;
}

if (require.main === module) {
  try {
    const uriPath = process.argv[2];
    if (!uriPath) throw new Error('PREVIEW_MIGRATION_URI_FILE_REQUIRED');
    const connectionUri = fs.readFileSync(uriPath, 'utf8').trim();
    process.stdout.write(renderPreviewMigrationRolePasswordSql(connectionUri));
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { renderPreviewMigrationRolePasswordSql };
