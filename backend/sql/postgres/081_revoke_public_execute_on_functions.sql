-- 081: remove implicit PUBLIC EXECUTE from every function in the public schema.
-- PostgreSQL grants EXECUTE to PUBLIC by default; SECURITY DEFINER helpers and the
-- tenant session-context accessors must not be callable by arbitrary roles.
BEGIN;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public
  TO opscore_app, opscore_worker, opscore_migrator, opscore_auth_definer;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
COMMIT;
