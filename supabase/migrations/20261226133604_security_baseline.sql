-- Nothing is reachable through the API unless a migration grants it explicitly.

-- Helper functions with raised rights live here. This schema is not exposed by the API.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated;

-- PostgreSQL lets everyone run new functions. That default is global, so it cannot be
-- revoked for a single schema.
alter default privileges for role postgres
  revoke execute on functions from public;
