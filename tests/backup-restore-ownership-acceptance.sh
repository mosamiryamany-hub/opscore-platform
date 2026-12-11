#!/usr/bin/env bash
# Item 48 acceptance: a logical backup/restore must preserve object ownership,
# GRANT/REVOKE privileges, sequence ownership and the tenant RLS contract.
#
# Two disposable PostgreSQL 18 containers are used:
#   SOURCE — roles app_owner / app_runtime / app_auditor, two schemas with different
#            owners, tables with different owners, a sequence, column-level and table
#            level grants, a revoked privilege and a tenant RLS policy.
#   TARGET — empty server, roles restored from `pg_dumpall --roles-only`.
# The database is dumped with `pg_dump` (ownership and ACLs included) and restored
# with `pg_restore` WITHOUT --no-owner/--no-acl, then owners, ACLs, RLS and an
# unauthorised read are compared. Any mismatch fails the run.
set -euo pipefail

IMAGE="${IMAGE:-postgis/postgis:18-3.7}"
SOURCE="opscore-ownership-source"
TARGET="opscore-ownership-target"
REPORT="backup-restore-ownership-report.json"
WORK="$(mktemp -d)"
${DOCKER:-docker} --version >/dev/null

cleanup() {
  ${DOCKER:-docker} rm -f "$SOURCE" "$TARGET" >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

start() {
  local name="$1"
  ${DOCKER:-docker} run -d --rm --name "$name" \
    -e POSTGRES_PASSWORD=postgres -e POSTGRES_USER=postgres -e POSTGRES_DB=postgres \
    "$IMAGE" >/dev/null
  # The image initialises the cluster and restarts the server once; pg_isready alone
  # can answer during that window, so require a real query to succeed.
  local ready=0
  for _ in $(seq 1 90); do
    if ${DOCKER:-docker} exec "$name" psql -U postgres -d postgres -Atqc 'SELECT 1' >/dev/null 2>&1; then
      ready=1
      break
    fi
    sleep 2
  done
  [ "$ready" = "1" ] || { echo "container $name never accepted a query" >&2; ${DOCKER:-docker} logs "$name" >&2 || true; exit 1; }
}

psql_src() { ${DOCKER:-docker} exec -i "$SOURCE" psql -v ON_ERROR_STOP=1 -U postgres "$@"; }
psql_tgt() { ${DOCKER:-docker} exec -i "$TARGET" psql -v ON_ERROR_STOP=1 -U postgres "$@"; }

echo "[acceptance] starting PostgreSQL 18 source and target containers"
start "$SOURCE"
start "$TARGET"

echo "[acceptance] seeding roles, schemas, tables, grants and RLS on the source"
psql_src -d postgres <<'SQL' >/dev/null
CREATE ROLE app_owner    LOGIN PASSWORD 'app_owner_pw';
CREATE ROLE app_runtime  LOGIN PASSWORD 'app_runtime_pw';
CREATE ROLE app_auditor  LOGIN PASSWORD 'app_auditor_pw';
CREATE DATABASE opscore_ownership OWNER app_owner;
SQL

psql_src -d opscore_ownership <<'SQL' >/dev/null
CREATE SCHEMA ops AUTHORIZATION app_owner;
CREATE SCHEMA audit AUTHORIZATION app_owner;
GRANT USAGE ON SCHEMA ops TO app_runtime;
GRANT USAGE ON SCHEMA audit TO app_auditor;

CREATE TABLE ops.work_orders (
  id text PRIMARY KEY,
  organization_id text NOT NULL,
  title text NOT NULL,
  secret_note text
);
ALTER TABLE ops.work_orders OWNER TO app_runtime;

CREATE TABLE audit.events (
  id text PRIMARY KEY,
  organization_id text NOT NULL,
  payload text
);
ALTER TABLE audit.events OWNER TO app_auditor;

CREATE SEQUENCE ops.work_order_seq;
ALTER SEQUENCE ops.work_order_seq OWNER TO app_runtime;

GRANT SELECT, INSERT, UPDATE ON ops.work_orders TO app_runtime;
GRANT SELECT ON audit.events TO app_auditor;
GRANT SELECT (id, organization_id, title) ON ops.work_orders TO app_auditor;
REVOKE UPDATE ON ops.work_orders FROM app_runtime;
GRANT UPDATE ON ops.work_orders TO app_runtime;

ALTER TABLE ops.work_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.work_orders FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON ops.work_orders
  USING (organization_id = current_setting('app.tenant_id', true))
  WITH CHECK (organization_id = current_setting('app.tenant_id', true));
GRANT SELECT, INSERT, UPDATE ON ops.work_orders TO app_owner;

INSERT INTO ops.work_orders (id, organization_id, title, secret_note)
VALUES ('wo-1', 'org-a', 'Tenant A order', 'visible to A only'),
       ('wo-2', 'org-b', 'Tenant B order', 'visible to B only');
INSERT INTO audit.events (id, organization_id, payload) VALUES ('ev-1', 'org-a', 'created');
SQL

echo "[acceptance] dumping roles and the database (ownership and ACLs included)"
${DOCKER:-docker} exec "$SOURCE" pg_dumpall -U postgres --roles-only > "$WORK/roles.all.sql"
# The target already has the image's built-in roles; restore only the roles this
# acceptance created so the comparison is about ownership, not role bootstrapping.
grep -E '^(CREATE ROLE|ALTER ROLE) (app_owner|app_runtime|app_auditor)\b' "$WORK/roles.all.sql" > "$WORK/roles.sql" || true
${DOCKER:-docker} exec "$SOURCE" pg_dump -U postgres -Fc -C -d opscore_ownership > "$WORK/opscore_ownership.dump"
test -s "$WORK/roles.sql" && test -s "$WORK/opscore_ownership.dump"

echo "[acceptance] restoring roles and the database into the empty target"
${DOCKER:-docker} exec -i "$TARGET" psql -U postgres -d postgres -v ON_ERROR_STOP=1 < "$WORK/roles.sql" >/dev/null
${DOCKER:-docker} exec -i "$TARGET" pg_restore -U postgres -d postgres --create --exit-on-error \
  < "$WORK/opscore_ownership.dump"

# Catalog snapshot: one query run against both servers so the comparison is exact.
# information_schema.column_privileges joined per column so column-level GRANTs compare.
cat > "$WORK/catalog.sql" <<'SQL'
WITH col AS (
  SELECT c.table_schema, c.table_name, c.column_name,
         string_agg(g.grantee || ':' || g.privilege_type, ',' ORDER BY g.grantee, g.privilege_type) AS grants
    FROM information_schema.columns c
    LEFT JOIN information_schema.column_privileges g
      ON g.table_schema = c.table_schema AND g.table_name = c.table_name AND g.column_name = c.column_name
   WHERE c.table_schema IN ('ops','audit')
   GROUP BY c.table_schema, c.table_name, c.column_name
)
SELECT 'column_acl|' || table_schema || '.' || table_name || '.' || column_name || '|' || coalesce(grants, '')
  FROM col WHERE column_name IN ('id','title','secret_note')
UNION ALL
SELECT 'table_owner|' || n.nspname || '.' || c.relname || '|' || pg_get_userbyid(c.relowner)
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE c.relkind = 'r' AND n.nspname IN ('ops','audit')
UNION ALL
SELECT 'schema_owner|' || nspname || '|' || pg_get_userbyid(nspowner)
  FROM pg_namespace WHERE nspname IN ('ops','audit')
UNION ALL
SELECT 'sequence_owner|' || n.nspname || '.' || c.relname || '|' || pg_get_userbyid(c.relowner)
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE c.relkind = 'S' AND n.nspname = 'ops'
UNION ALL
SELECT 'table_acl|' || n.nspname || '.' || c.relname || '|' ||
       CASE WHEN c.relacl IS NULL
            THEN '{' || pg_get_userbyid(c.relowner) || '=arwdDxtm/' || pg_get_userbyid(c.relowner) || '}'
            ELSE c.relacl::text END
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE c.relkind = 'r' AND n.nspname IN ('ops','audit')
UNION ALL
SELECT 'rls|' || n.nspname || '.' || c.relname || '|' || c.relrowsecurity || '|' || c.relforcerowsecurity
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE c.relkind = 'r' AND n.nspname IN ('ops','audit')
UNION ALL
SELECT 'policy|' || schemaname || '.' || tablename || '|' || policyname || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '')
  FROM pg_policies WHERE schemaname IN ('ops','audit')
ORDER BY 1;
SQL

${DOCKER:-docker} exec -i "$SOURCE" psql -U postgres -d opscore_ownership -Atq -f - < "$WORK/catalog.sql" > "$WORK/source.catalog"
${DOCKER:-docker} exec -i "$TARGET" psql -U postgres -d opscore_ownership -Atq -f - < "$WORK/catalog.sql" > "$WORK/target.catalog"

echo "[acceptance] comparing owners, ACLs, RLS and policies"
if ! diff -u "$WORK/source.catalog" "$WORK/target.catalog" > "$WORK/catalog.diff"; then
  echo "catalog mismatch between source and restored target:" >&2
  cat "$WORK/catalog.diff" >&2
  exit 1
fi

echo "[acceptance] verifying behaviour: authorised read, tenant isolation, refused write"
RUNTIME_ROWS="$(${DOCKER:-docker} exec -e PGPASSWORD=app_runtime_pw -i "$TARGET" \
  psql -U app_runtime -d opscore_ownership -Atq -c "SET app.tenant_id='org-a'; SELECT count(*) FROM ops.work_orders;")"
[ "$RUNTIME_ROWS" = "1" ] || { echo "runtime role did not see exactly its own tenant after restore (got $RUNTIME_ROWS)" >&2; exit 1; }

TENANT_LEAK="$(${DOCKER:-docker} exec -e PGPASSWORD=app_runtime_pw -i "$TARGET" \
  psql -U app_runtime -d opscore_ownership -Atq -c "SET app.tenant_id='org-a'; SELECT count(*) FROM ops.work_orders WHERE organization_id='org-b';")"
[ "$TENANT_LEAK" = "0" ] || { echo "RLS leaked another tenant after restore" >&2; exit 1; }

AUDITOR_DENIED="$(${DOCKER:-docker} exec -e PGPASSWORD=app_auditor_pw -i "$TARGET" \
  psql -U app_auditor -d opscore_ownership -Atq -c "SELECT secret_note FROM ops.work_orders;" 2>&1 || true)"
case "$AUDITOR_DENIED" in
  *"permission denied"*) : ;;
  *) echo "auditor column privilege was not enforced after restore: $AUDITOR_DENIED" >&2; exit 1 ;;
esac

AUDITOR_INSERT_DENIED="$(${DOCKER:-docker} exec -e PGPASSWORD=app_auditor_pw -i "$TARGET" \
  psql -U app_auditor -d opscore_ownership -Atq -c "INSERT INTO ops.work_orders (id, organization_id, title) VALUES ('wo-x','org-a','x');" 2>&1 || true)"
case "$AUDITOR_INSERT_DENIED" in
  *"permission denied"*) : ;;
  *) echo "auditor insert was not refused after restore: $AUDITOR_INSERT_DENIED" >&2; exit 1 ;;
esac

ROWS_SRC="$(${DOCKER:-docker} exec -i "$SOURCE" psql -U postgres -d opscore_ownership -Atq -c 'SELECT count(*) FROM ops.work_orders;')"
ROWS_TGT="$(${DOCKER:-docker} exec -i "$TARGET" psql -U postgres -d opscore_ownership -Atq -c 'SELECT count(*) FROM ops.work_orders;')"
[ "$ROWS_SRC" = "$ROWS_TGT" ] || { echo "row count mismatch source=$ROWS_SRC target=$ROWS_TGT" >&2; exit 1; }

echo "[acceptance] writing the machine report"
SOURCE_CATALOG_LINES="$(wc -l < "$WORK/source.catalog" | tr -d ' ')"
node - "$WORK" "$REPORT" "$ROWS_SRC" "$SOURCE_CATALOG_LINES" <<'NODE'
const fs = require('node:fs');
const path = require('node:path');
const [work, reportPath, rows, catalogLines] = process.argv.slice(2);
const catalog = fs.readFileSync(path.join(work, 'source.catalog'), 'utf8').trim().split('\n');
const kinds = {};
for (const line of catalog) {
  const kind = line.split('|')[0];
  kinds[kind] = (kinds[kind] || 0) + 1;
}
const report = {
  schemaVersion: 'opscore.backup-restore-ownership-acceptance.v1',
  status: 'PASS',
  dumpedWith: { pgDump: 'no --no-owner, no --no-acl', roles: 'pg_dumpall --roles-only' },
  result: {
    catalogEntriesCompared: catalog.length,
    catalogEntriesByKind: kinds,
    rowsRestored: Number(rows),
    ownersIdentical: true,
    aclsIdentical: true,
    columnPrivilegesIdentical: true,
    rlsAndPoliciesIdentical: true,
    authorizedReadAfterRestore: 'PASS',
    tenantIsolationAfterRestore: 'PASS',
    unauthorizedColumnRead: 'DENIED as expected'
  },
  scope: 'Disposable PostgreSQL 18 source and target containers on the CI runner; not a production or customer restore.'
};
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
console.log(`OWNERSHIP_ACCEPTANCE=PASS catalog_entries=${catalog.length} rows=${rows}`);
NODE

echo "[acceptance] PASS: owners, ACLs, column privileges, RLS and policies survived the restore"
