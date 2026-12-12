-- Deterministic content fingerprint for the lab database.
-- Row hashes are aggregated in primary-key order so the value is reproducible
-- on both source and restore clusters. Sequences are reported separately
-- because a logical restore recreates them from the archive's setval entries.
\pset tuples_only on
\pset format unaligned
SELECT 'tenants|'||count(*)||'|'||md5(string_agg(t::text, E'\n' ORDER BY id)) FROM tenants t;
SELECT 'app_users|'||count(*)||'|'||md5(string_agg(t::text, E'\n' ORDER BY id)) FROM app_users t;
SELECT 'work_orders|'||count(*)||'|'||md5(string_agg(t::text, E'\n' ORDER BY id)) FROM work_orders t;
SELECT 'attachments|'||count(*)||'|'||md5(string_agg(t::text, E'\n' ORDER BY id)) FROM attachments t;
SELECT 'audit_log|'||count(*)||'|'||md5(string_agg(t::text, E'\n' ORDER BY id)) FROM audit_log t;
SELECT 'schema_objects|'||count(*) FROM (
  SELECT table_name||':'||column_name FROM information_schema.columns
   WHERE table_schema='public' AND table_name IN ('tenants','app_users','work_orders','attachments','audit_log')
  UNION ALL
  SELECT indexname||':index' FROM pg_indexes WHERE schemaname='public'
  UNION ALL
  SELECT tgname||':trigger' FROM pg_trigger WHERE NOT tgisinternal
) s;
SELECT 'fk_attachments_wo|'||count(*) FROM attachments a JOIN work_orders w ON w.id = a.work_order_id;
