-- Shared lead capture table for the Lúmina W landings: public.leads
--
-- One table in the PRODUCTION Supabase project, shared by three products.
-- Each landing writes it from its own server-side Vercel Function:
--   terracore-page  api/lead.ts     product = 'terracore'
--   okroot-page     api/lead.ts     product = 'okroot'
--   luminaw-page    api/contact.ts  product = 'luminaw'
-- There is no staging database: preview/stg deployments store nothing.
--
-- This file is byte-identical in terracore-page, okroot-page and luminaw-page.
-- The three copies describe the same table: change all three in the same
-- task, or none. There is no migration tool; run it by hand, once, in the
-- Supabase SQL editor of the production project. It is idempotent.
--
-- Data rules (enforced by each API, not here):
--   * product is set by the server, never taken from the browser.
--   * email is trimmed and lowercased before insert, so UNIQUE (product, email)
--     rejects a second lead with the same email for the same product. The
--     same email may exist once per product.
--   * consent_at is the server time at which the form, with its required
--     consent checkbox, was accepted.
--   * No IP address is stored. OKroot stores no health data.
--   * Stored values are stable English codes, never translated labels.
--   * Only id, created_at, product, email, name and consent_at are required
--     here; each API requires the fields of its own form.
--
-- Access model: RLS is on and there is no policy, so the anon and
-- authenticated roles can neither read nor write any row. The functions write
-- with the service_role key, which bypasses RLS and lives only in Vercel's
-- server-side environment variables. Do not add a public insert or select
-- policy: browsers must never write or read this table directly.

create table if not exists public.leads (
  id             uuid        primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  product        text        not null,
  email          text        not null,
  name           text        not null,
  consent_at     timestamptz not null,
  phone          text,
  company        text,
  message        text,
  source         text,
  locale         text,
  user_agent     text,
  region         text,
  operation_size text,
  need           text,
  stage          text,
  constraint leads_product_check check (product in ('terracore', 'okroot', 'luminaw')),
  constraint leads_product_email_key unique (product, email)
);

alter table public.leads enable row level security;

-- Defense in depth on top of RLS: remove the default table grants Supabase
-- gives the API roles, so a policy added by mistake still exposes nothing.
revoke all on table public.leads from anon, authenticated;

-- Refresh PostgREST's schema cache so the table is reachable immediately.
notify pgrst, 'reload schema';
