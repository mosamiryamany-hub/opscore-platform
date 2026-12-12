-- 088: normalize financial amount columns to exact-decimal NUMERIC.
-- This migration preserves the value PostgreSQL converts from the existing
-- float8 representation; it deliberately chooses no currency-specific scale.
-- Non-finite legacy values are rejected before any ALTER so they require
-- explicit data remediation instead of silently becoming financial records.
BEGIN;

DO $preflight$
DECLARE
  item record;
  current_type text;
  non_finite_count bigint;
BEGIN
  FOR item IN
    SELECT * FROM (VALUES
      ('estimate_lines', 'unit_price'),
      ('invoice_lines', 'unit_price'),
      ('invoices', 'amount_paid'),
      ('operational_financial_settings', 'labor_cost_per_hour')
    ) AS expected(table_name, column_name)
  LOOP
    SELECT format_type(a.atttypid, a.atttypmod)
      INTO current_type
      FROM pg_catalog.pg_attribute a
      JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relname = item.table_name
       AND a.attname = item.column_name
       AND a.attnum > 0
       AND NOT a.attisdropped;

    IF current_type IS NULL THEN
      RAISE EXCEPTION 'MIGRATION_088_REQUIRED_FINANCIAL_COLUMN_MISSING: %.%',
        item.table_name, item.column_name;
    END IF;

    IF current_type NOT IN ('double precision', 'numeric') THEN
      RAISE EXCEPTION 'MIGRATION_088_UNEXPECTED_FINANCIAL_TYPE: %.% is %',
        item.table_name, item.column_name, current_type;
    END IF;

    IF current_type = 'double precision' THEN
      EXECUTE format(
        'SELECT count(*) FROM public.%I WHERE %I IS NOT NULL AND (%I::text IN (''NaN'', ''Infinity'', ''-Infinity''))',
        item.table_name, item.column_name, item.column_name
      ) INTO non_finite_count;

      IF non_finite_count <> 0 THEN
        RAISE EXCEPTION 'MIGRATION_088_NON_FINITE_FINANCIAL_VALUES: %.% count=%',
          item.table_name, item.column_name, non_finite_count;
      END IF;
    END IF;
  END LOOP;
END
$preflight$;

DO $convert$
DECLARE
  item record;
  current_type text;
BEGIN
  FOR item IN
    SELECT * FROM (VALUES
      ('estimate_lines', 'unit_price'),
      ('invoice_lines', 'unit_price'),
      ('invoices', 'amount_paid'),
      ('operational_financial_settings', 'labor_cost_per_hour')
    ) AS expected(table_name, column_name)
  LOOP
    SELECT format_type(a.atttypid, a.atttypmod)
      INTO current_type
      FROM pg_catalog.pg_attribute a
      JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relname = item.table_name
       AND a.attname = item.column_name
       AND a.attnum > 0
       AND NOT a.attisdropped;

    IF current_type = 'double precision' THEN
      EXECUTE format(
        'ALTER TABLE public.%I ALTER COLUMN %I TYPE numeric USING %I::numeric',
        item.table_name, item.column_name, item.column_name
      );
    END IF;
  END LOOP;
END
$convert$;

DO $verify$
DECLARE
  wrong_types text;
BEGIN
  SELECT string_agg(format('%I.%I=%s', c.relname, a.attname,
                           format_type(a.atttypid, a.atttypmod)), ', ' ORDER BY c.relname, a.attname)
    INTO wrong_types
    FROM (VALUES
      ('estimate_lines', 'unit_price'),
      ('invoice_lines', 'unit_price'),
      ('invoices', 'amount_paid'),
      ('operational_financial_settings', 'labor_cost_per_hour')
    ) AS expected(table_name, column_name)
    JOIN pg_catalog.pg_class c ON c.relname = expected.table_name
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
    JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid
      AND a.attname = expected.column_name AND a.attnum > 0 AND NOT a.attisdropped
   WHERE format_type(a.atttypid, a.atttypmod) <> 'numeric';

  IF wrong_types IS NOT NULL THEN
    RAISE EXCEPTION 'MIGRATION_088_FINANCIAL_NUMERIC_VERIFY_FAILED: %', wrong_types;
  END IF;
END
$verify$;

COMMIT;
