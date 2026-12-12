-- 089: close every remaining public foreign-key index gap from the live catalogue.
-- Indexes are added only where no valid, ready, non-partial B-tree index has
-- the FK columns as its leading key columns. Existing suitable indexes are reused.
-- The migration is transactional and does not alter rows or constraints.
BEGIN;

DO $cover$
DECLARE
  fk record;
  has_covering_index boolean;
  index_name text;
  index_columns text;
BEGIN
  FOR fk IN
    SELECT con.oid AS constraint_oid,
           con.conrelid AS child_oid,
           con.conkey AS child_columns,
           con.conname AS constraint_name,
           ns.nspname AS schema_name,
           child.relname AS table_name
      FROM pg_catalog.pg_constraint con
      JOIN pg_catalog.pg_class child ON child.oid = con.conrelid
      JOIN pg_catalog.pg_namespace ns ON ns.oid = child.relnamespace
     WHERE con.contype = 'f'
       AND ns.nspname = 'public'
       AND child.relkind IN ('r', 'p')
     ORDER BY ns.nspname, child.relname, con.conname
  LOOP
    SELECT EXISTS (
      SELECT 1
        FROM pg_catalog.pg_index idx
        JOIN pg_catalog.pg_class index_rel ON index_rel.oid = idx.indexrelid
        JOIN pg_catalog.pg_am am ON am.oid = index_rel.relam
       WHERE idx.indrelid = fk.child_oid
         AND idx.indisvalid
         AND idx.indisready
         AND idx.indislive
         AND idx.indpred IS NULL
         AND idx.indexprs IS NULL
         AND am.amname = 'btree'
         AND idx.indnkeyatts >= cardinality(fk.child_columns)
         AND ARRAY(
           SELECT key.attnum
             FROM unnest(idx.indkey::smallint[]) WITH ORDINALITY AS key(attnum, ordinality)
            WHERE key.ordinality <= cardinality(fk.child_columns)
            ORDER BY key.ordinality
         ) = fk.child_columns
    ) INTO has_covering_index;

    IF NOT has_covering_index THEN
      SELECT string_agg(format('%I', a.attname), ', ' ORDER BY key.ordinality)
        INTO index_columns
        FROM unnest(fk.child_columns) WITH ORDINALITY AS key(attnum, ordinality)
        JOIN pg_catalog.pg_attribute a
          ON a.attrelid = fk.child_oid
         AND a.attnum = key.attnum
         AND NOT a.attisdropped;

      IF index_columns IS NULL THEN
        RAISE EXCEPTION 'MIGRATION_089_FK_COLUMN_METADATA_INVALID: %.% (%).',
          fk.schema_name, fk.table_name, fk.constraint_name;
      END IF;

      index_name := left('ix_fk_' || fk.table_name || '_' || fk.constraint_name, 45)
                    || '_' || substr(md5(fk.schema_name || '.' || fk.table_name || '.' || fk.constraint_name), 1, 12);

      IF pg_catalog.to_regclass(format('%I.%I', fk.schema_name, index_name)) IS NOT NULL THEN
        RAISE EXCEPTION 'MIGRATION_089_INDEX_NAME_COLLISION: %.%', fk.table_name, index_name;
      END IF;

      EXECUTE format(
        'CREATE INDEX %I ON %I.%I USING btree (%s)',
        index_name, fk.schema_name, fk.table_name, index_columns
      );
    END IF;
  END LOOP;
END
$cover$;

DO $verify$
DECLARE
  uncovered_count bigint;
BEGIN
  SELECT count(*)
    INTO uncovered_count
    FROM pg_catalog.pg_constraint con
    JOIN pg_catalog.pg_class child ON child.oid = con.conrelid
    JOIN pg_catalog.pg_namespace ns ON ns.oid = child.relnamespace
   WHERE con.contype = 'f'
     AND ns.nspname = 'public'
     AND child.relkind IN ('r', 'p')
     AND NOT EXISTS (
       SELECT 1
         FROM pg_catalog.pg_index idx
         JOIN pg_catalog.pg_class index_rel ON index_rel.oid = idx.indexrelid
         JOIN pg_catalog.pg_am am ON am.oid = index_rel.relam
        WHERE idx.indrelid = con.conrelid
          AND idx.indisvalid
          AND idx.indisready
          AND idx.indislive
          AND idx.indpred IS NULL
          AND idx.indexprs IS NULL
          AND am.amname = 'btree'
          AND idx.indnkeyatts >= cardinality(con.conkey)
          AND ARRAY(
              SELECT key.attnum
                FROM unnest(idx.indkey::smallint[]) WITH ORDINALITY AS key(attnum, ordinality)
               WHERE key.ordinality <= cardinality(con.conkey)
               ORDER BY key.ordinality
            ) = con.conkey
     );

  IF uncovered_count <> 0 THEN
    RAISE EXCEPTION 'MIGRATION_089_FOREIGN_KEY_COVERAGE_FAILED: %', uncovered_count;
  END IF;
END
$verify$;

COMMIT;
