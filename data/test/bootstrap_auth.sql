-- Minimal stand-in for the Supabase-managed auth schema used only in CI.
CREATE SCHEMA auth;
CREATE TABLE auth.users (
    id uuid PRIMARY KEY,
    email text UNIQUE
);

CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;

