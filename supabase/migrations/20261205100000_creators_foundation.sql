-- ═══════════════════════════════════════════════════════════════════════════════
-- MSLAB Creators — Phase 1: registration, approval, permissions, foundation
-- (docs/CREATOR_MARKETPLACE_AUDIT.md §5, approved by the owner on 2026-12-04)
--
--  * creator_applications (+ status history): anyone may apply through the public form; only
--    the server (submission key) can insert, through submit_creator_application().
--  * creators: one row per approved applicant who signed in, created by creator_claim_account()
--    for the signed-in user whose e-mail matches an APPROVED application. Separate from
--    admin_profiles: a creator is never staff, and staff are never creators by default.
--  * creator_terms_versions / creator_terms_acceptances: the creator must accept the current
--    terms before using the workspace.
--  * Staff screens use two new permissions: creators.applications.review, creators.manage
--    (the Administrator role holds every permission implicitly).
--
-- Additive only: no existing table, function or row is changed. Every table has RLS; no table
-- accepts direct writes from anon/authenticated (RPC only). Apply on staging first, and on the
-- live project only with the owner's separate, explicit approval.
-- ═══════════════════════════════════════════════════════════════════════════════

-- ─── 1. Types ────────────────────────────────────────────────────────────────
create type public.creator_application_status as enum ('pending', 'under_review', 'approved', 'rejected');
create type public.creator_account_status as enum ('active', 'suspended', 'blocked');

-- Link checks used by the CHECK constraints below (also enforced by the server's Zod schema).
-- Public https address only: host with a dot, no credentials, no spaces, at most 300 characters.
create or replace function private.is_public_https_url(p_url text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_url is not null
    and char_length(p_url) <= 300
    and p_url ~ '^https://[A-Za-z0-9._-]+\.[A-Za-z0-9-]{2,}(:[0-9]{1,5})?([/?#][^[:space:]]*)?$';
$$;

-- [{ "network": <known network>, "url": <public https> }, …], at most 6, no other keys.
create or replace function private.creator_social_links_valid(p_links jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_links) = 'array'
    and jsonb_array_length(p_links) <= 6
    and not exists (
      select 1 from jsonb_array_elements(p_links) e
      where jsonb_typeof(e) <> 'object'
        or (select count(*) from jsonb_object_keys(e)) <> 2
        or coalesce(e ->> 'network', '') not in ('instagram', 'tiktok', 'facebook', 'youtube', 'behance', 'x', 'website', 'other')
        or not private.is_public_https_url(e ->> 'url')
    );
$$;

create or replace function private.creator_portfolio_valid(p_urls text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select cardinality(p_urls) <= 5
    and not exists (select 1 from unnest(p_urls) u where not private.is_public_https_url(u));
$$;
revoke execute on function private.is_public_https_url(text) from public, anon, authenticated;
revoke execute on function private.creator_social_links_valid(jsonb) from public, anon, authenticated;
revoke execute on function private.creator_portfolio_valid(text[]) from public, anon, authenticated;

-- ─── 2. Applications ─────────────────────────────────────────────────────────
create sequence public.creator_application_reference_seq;

create table public.creator_applications (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique
    default ('CRE-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.creator_application_reference_seq')::text, 6, '0')),
  submission_id uuid not null unique,
  locale public.locale_code not null default 'fr',
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  email public.email_address not null check (email = lower(email)),
  phone public.phone_e164 not null,
  city text check (char_length(city) <= 80),
  description text not null check (char_length(btrim(description)) between 30 and 2000),
  -- [{ "network": "instagram", "url": "https://…" }, …] (validated by the server action too).
  social_links jsonb not null default '[]'::jsonb
    check (private.creator_social_links_valid(social_links)),
  portfolio_urls text[] not null default '{}'
    check (private.creator_portfolio_valid(portfolio_urls)),
  consent boolean not null check (consent),
  status public.creator_application_status not null default 'pending',
  rejection_reason text check (char_length(rejection_reason) <= 1000),
  reviewed_by uuid references public.admin_profiles (id) on delete set null,
  reviewed_at timestamptz,
  ip_hash text check (ip_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint creator_applications_reason
    check (status <> 'rejected' or char_length(btrim(coalesce(rejection_reason, ''))) >= 5),
  constraint creator_applications_has_work
    check (jsonb_array_length(social_links) + cardinality(portfolio_urls) >= 1)
);
comment on table public.creator_applications is
  'MSLAB Creators applications (Phase 1). Written only through submit_creator_application / review_creator_application.';

-- One open (or approved) application per e-mail; a rejected applicant may apply again.
create unique index creator_applications_open_email
  on public.creator_applications (email)
  where status in ('pending', 'under_review', 'approved');
create index creator_applications_status_created on public.creator_applications (status, created_at desc);
create index creator_applications_ip_created on public.creator_applications (ip_hash, created_at);

create trigger creator_applications_set_updated_at before update on public.creator_applications
  for each row execute function public.set_updated_at();

create table public.creator_application_events (
  id bigint generated always as identity primary key,
  application_id uuid not null references public.creator_applications (id) on delete cascade,
  from_status public.creator_application_status,
  to_status public.creator_application_status not null,
  note text check (char_length(note) <= 1000),
  created_by uuid references public.admin_profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index creator_application_events_app on public.creator_application_events (application_id, created_at);

-- ─── 3. Creators ─────────────────────────────────────────────────────────────
create table public.creators (
  id uuid primary key references auth.users (id) on delete cascade,
  application_id uuid not null unique references public.creator_applications (id) on delete restrict,
  display_name text not null check (char_length(btrim(display_name)) between 2 and 80),
  -- Public store address (/createurs/<slug>, Phase 3). Chosen by the creator; unique.
  slug text unique check (
    slug ~ '^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])?$'
    and slug !~ '--'
    and slug not in ('admin', 'mslab', 'api', 'studio', 'shop', 'boutique', 'createurs', 'creators', 'support', 'aide', 'help', 'contact', 'devis', 'quote', 'login', 'connexion', 'espace', 'workspace', 'new', 'edit', 'settings')
  ),
  bio text check (char_length(bio) <= 1000),
  social_links jsonb not null default '[]'::jsonb
    check (private.creator_social_links_valid(social_links)),
  status public.creator_account_status not null default 'active',
  status_reason text check (char_length(status_reason) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint creators_status_reason
    check (status = 'active' or char_length(btrim(coalesce(status_reason, ''))) >= 5)
);
comment on table public.creators is
  'Approved creators with a sign-in (Phase 1). Not staff: no admin_profiles row. Changed only through RPCs.';

create trigger creators_set_updated_at before update on public.creators
  for each row execute function public.set_updated_at();

create table public.creator_account_events (
  id bigint generated always as identity primary key,
  creator_id uuid not null references public.creators (id) on delete cascade,
  from_status public.creator_account_status,
  to_status public.creator_account_status not null,
  note text check (char_length(note) <= 1000),
  created_by uuid references public.admin_profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index creator_account_events_creator on public.creator_account_events (creator_id, created_at);

-- ─── 4. Terms ────────────────────────────────────────────────────────────────
-- The text itself lives in the repository (src/content/creator-terms); a version becomes
-- acceptable only once staff publish it here. Only one version is current at a time.
create table public.creator_terms_versions (
  version text primary key check (version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}(\.[0-9]+)?$'),
  is_current boolean not null default false,
  published_by uuid references public.admin_profiles (id) on delete set null,
  published_at timestamptz not null default now()
);
create unique index creator_terms_versions_one_current on public.creator_terms_versions (is_current) where is_current;

create table public.creator_terms_acceptances (
  id bigint generated always as identity primary key,
  creator_id uuid not null references public.creators (id) on delete cascade,
  version text not null references public.creator_terms_versions (version) on delete restrict,
  locale public.locale_code not null,
  -- SHA-256 of the exact text shown to the creator, computed by the server.
  text_sha256 text not null check (text_sha256 ~ '^[a-f0-9]{64}$'),
  ip_hash text check (ip_hash ~ '^[a-f0-9]{64}$'),
  accepted_at timestamptz not null default now(),
  unique (creator_id, version)
);

-- ─── 5. Permissions (Administrator holds them implicitly) ─────────────────────
insert into public.permissions (key, module, sort_order) values
  ('creators.applications.review', 'creators', 200),
  ('creators.manage',              'creators', 201)
on conflict (key) do nothing;

-- ─── 6. Helpers ──────────────────────────────────────────────────────────────
create or replace function private.current_creator_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id from public.creators c where c.id = (select auth.uid());
$$;
revoke execute on function private.current_creator_id() from public, anon, authenticated;

-- Approved + active + current terms accepted: the condition for the Studio and, later, publishing.
create or replace function private.is_active_creator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.creators c
    join public.creator_applications a on a.id = c.application_id and a.status = 'approved'
    join public.creator_terms_versions v on v.is_current
    join public.creator_terms_acceptances t on t.creator_id = c.id and t.version = v.version
    where c.id = (select auth.uid()) and c.status = 'active'
  );
$$;
revoke execute on function private.is_active_creator() from public, anon, authenticated;

-- ─── 7. Public RPCs (server-held submission key) ─────────────────────────────
create or replace function public.submit_creator_application(payload jsonb, submission_key text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_submission uuid;
  v_ip text := nullif(payload ->> 'ip_hash', '');
  v_email text := lower(btrim(payload ->> 'email'));
  v_reference text;
  v_id uuid;
  v_portfolio text[];
begin
  perform private.check_submission_key(submission_key);

  begin
    v_submission := (payload ->> 'submission_id')::uuid;
  exception when invalid_text_representation then
    raise exception 'invalid_payload' using errcode = '22023';
  end;
  if v_submission is null
     or jsonb_typeof(coalesce(payload -> 'social_links', '[]'::jsonb)) <> 'array'
     or jsonb_typeof(coalesce(payload -> 'portfolio_urls', '[]'::jsonb)) <> 'array' then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;

  -- Idempotency: a retried submission returns the original reference.
  select reference into v_reference from public.creator_applications where submission_id = v_submission;
  if found then
    return v_reference;
  end if;

  if v_ip is not null and (
    select count(*) from public.creator_applications
    where ip_hash = v_ip and created_at > now() - interval '1 hour'
  ) >= 3 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.creator_applications
    where email = v_email and status in ('pending', 'under_review', 'approved')
  ) then
    raise exception 'duplicate_application' using errcode = 'P0001';
  end if;

  select coalesce(array_agg(value), '{}') into v_portfolio
  from jsonb_array_elements_text(coalesce(payload -> 'portfolio_urls', '[]'::jsonb));

  insert into public.creator_applications (
    submission_id, locale, full_name, email, phone, city, description, social_links,
    portfolio_urls, consent, ip_hash
  ) values (
    v_submission,
    coalesce(payload ->> 'locale', 'fr'),
    btrim(payload ->> 'full_name'),
    v_email,
    btrim(payload ->> 'phone'),
    nullif(btrim(payload ->> 'city'), ''),
    btrim(payload ->> 'description'),
    coalesce(payload -> 'social_links', '[]'::jsonb),
    v_portfolio,
    coalesce((payload ->> 'consent')::boolean, false),
    v_ip
  )
  returning id, reference into v_id, v_reference;

  insert into public.creator_application_events (application_id, from_status, to_status)
  values (v_id, null, 'pending');

  return v_reference;
end;
$$;
revoke execute on function public.submit_creator_application(jsonb, text) from public;
grant execute on function public.submit_creator_application(jsonb, text) to anon, authenticated;

-- Reference + e-mail → status (and the reason when rejected). Throttled like order tracking.
create or replace function public.track_creator_application(p_reference text, p_email text, submission_key text, ip_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ip text := nullif(ip_hash, '');
  v_app public.creator_applications%rowtype;
begin
  perform private.check_submission_key(submission_key);

  if v_ip is not null and (
    select count(*) from private.tracking_attempts a
    where a.ip_hash = v_ip and a.created_at > now() - interval '10 minutes'
  ) >= 10 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into private.tracking_attempts (ip_hash) values (v_ip);

  select * into v_app from public.creator_applications
  where reference = upper(btrim(p_reference)) and email = lower(btrim(p_email));
  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'reference', v_app.reference,
    'status', v_app.status,
    'created_at', v_app.created_at,
    'reviewed_at', v_app.reviewed_at,
    'rejection_reason', case when v_app.status = 'rejected' then v_app.rejection_reason end
  );
end;
$$;
revoke execute on function public.track_creator_application(text, text, text, text) from public;
grant execute on function public.track_creator_application(text, text, text, text) to anon, authenticated;

-- Before sending a sign-in code: is this address an approved creator who is not blocked?
-- The page answers the same way either way (no account enumeration).
create or replace function public.creator_sign_in_allowed(p_email text, submission_key text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.check_submission_key(submission_key);
  return exists (
    select 1
    from public.creator_applications a
    left join public.creators c on c.application_id = a.id
    where a.email = lower(btrim(p_email)) and a.status = 'approved'
      and coalesce(c.status, 'active') <> 'blocked'
  );
end;
$$;
revoke execute on function public.creator_sign_in_allowed(text, text) from public;
grant execute on function public.creator_sign_in_allowed(text, text) to anon, authenticated;

-- ─── 8. Creator RPCs (signed-in creator) ─────────────────────────────────────
-- First sign-in: create the creator row for the APPROVED application matching the verified
-- e-mail of the session. Idempotent; refuses blocked accounts and e-mails without approval.
create or replace function public.creator_claim_account()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text := lower(coalesce((select auth.jwt() ->> 'email'), ''));
  v_app public.creator_applications%rowtype;
  v_existing public.creators%rowtype;
begin
  if v_uid is null or v_email = '' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- Staff accounts are never turned into creators.
  if exists (select 1 from public.admin_profiles where id = v_uid) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_existing from public.creators where id = v_uid;
  if found then
    if v_existing.status = 'blocked' then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    return v_existing.id;
  end if;

  select * into v_app from public.creator_applications
  where email = v_email and status = 'approved'
  order by reviewed_at desc nulls last
  limit 1;
  if not found or exists (select 1 from public.creators where application_id = v_app.id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  insert into public.creators (id, application_id, display_name, social_links)
  values (v_uid, v_app.id, left(btrim(v_app.full_name), 80), v_app.social_links);
  insert into public.creator_account_events (creator_id, from_status, to_status, note)
  values (v_uid, null, 'active', 'account_claimed');
  return v_uid;
end;
$$;
revoke execute on function public.creator_claim_account() from public, anon;
grant execute on function public.creator_claim_account() to authenticated;

-- What the workspace needs to decide which screen to show.
create or replace function public.my_creator_access()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select auth.uid()) is null then jsonb_build_object('state', 'signed_out')
    when not exists (select 1 from public.creators where id = (select auth.uid())) then jsonb_build_object('state', 'not_creator')
    else (
      select jsonb_build_object(
        'state', case
          when c.status = 'blocked' then 'blocked'
          when c.status = 'suspended' then 'suspended'
          when v.version is null then 'terms_unavailable'
          when t.id is null then 'needs_terms'
          else 'active'
        end,
        'current_terms', v.version,
        'status_reason', case when c.status <> 'active' then c.status_reason end
      )
      from public.creators c
      left join public.creator_terms_versions v on v.is_current
      left join public.creator_terms_acceptances t on t.creator_id = c.id and t.version = v.version
      where c.id = (select auth.uid())
    )
  end;
$$;
revoke execute on function public.my_creator_access() from public, anon;
grant execute on function public.my_creator_access() to authenticated;

create or replace function public.creator_accept_terms(p_version text, p_locale text, p_text_sha256 text, p_ip_hash text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.current_creator_id();
begin
  if v_uid is null or exists (select 1 from public.creators where id = v_uid and status = 'blocked') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.creator_terms_versions where version = p_version and is_current) then
    raise exception 'terms_outdated' using errcode = 'P0001';
  end if;
  insert into public.creator_terms_acceptances (creator_id, version, locale, text_sha256, ip_hash)
  values (v_uid, p_version, p_locale, lower(p_text_sha256), nullif(p_ip_hash, ''))
  on conflict (creator_id, version) do nothing;
end;
$$;
revoke execute on function public.creator_accept_terms(text, text, text, text) from public, anon;
grant execute on function public.creator_accept_terms(text, text, text, text) to authenticated;

-- Store profile. The slug is the future public address: unique, checked by the table.
create or replace function public.creator_update_profile(p_display_name text, p_slug text, p_bio text, p_social_links jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.current_creator_id();
begin
  if v_uid is null or not private.is_active_creator() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.creators
  set display_name = btrim(p_display_name),
      slug = nullif(lower(btrim(p_slug)), ''),
      bio = nullif(btrim(p_bio), ''),
      social_links = coalesce(p_social_links, '[]'::jsonb)
  where id = v_uid;
end;
$$;
revoke execute on function public.creator_update_profile(text, text, text, jsonb) from public, anon;
grant execute on function public.creator_update_profile(text, text, text, jsonb) to authenticated;

-- ─── 9. Staff RPCs ───────────────────────────────────────────────────────────
-- p_action: 'start_review' | 'approve' | 'reject' (reason required).
create or replace function public.review_creator_application(p_id uuid, p_action text, p_reason text default null)
returns public.creator_application_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_app public.creator_applications%rowtype;
  v_to public.creator_application_status;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not private.can('creators.applications.review') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_app from public.creator_applications where id = p_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  v_to := case p_action
    when 'start_review' then 'under_review'
    when 'approve' then 'approved'
    when 'reject' then 'rejected'
  end::public.creator_application_status;
  if v_to is null then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;
  if v_app.status in ('approved', 'rejected')
     or (v_to = 'under_review' and v_app.status <> 'pending') then
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;
  if v_to = 'rejected' and char_length(coalesce(v_reason, '')) < 5 then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;

  update public.creator_applications
  set status = v_to,
      rejection_reason = case when v_to = 'rejected' then v_reason end,
      reviewed_by = case when v_to in ('approved', 'rejected') then (select auth.uid()) else reviewed_by end,
      reviewed_at = case when v_to in ('approved', 'rejected') then now() else reviewed_at end
  where id = p_id;

  insert into public.creator_application_events (application_id, from_status, to_status, note, created_by)
  values (p_id, v_app.status, v_to, v_reason, (select auth.uid()));
  return v_to;
end;
$$;
revoke execute on function public.review_creator_application(uuid, text, text) from public, anon;
grant execute on function public.review_creator_application(uuid, text, text) to authenticated;

create or replace function public.set_creator_status(p_creator uuid, p_status text, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_creator public.creators%rowtype;
  v_to public.creator_account_status;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not private.can('creators.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  begin
    v_to := p_status::public.creator_account_status;
  exception when invalid_text_representation then
    raise exception 'invalid_payload' using errcode = '22023';
  end;

  select * into v_creator from public.creators where id = p_creator for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_creator.status = v_to then
    return;
  end if;
  if v_to <> 'active' and char_length(coalesce(v_reason, '')) < 5 then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;

  update public.creators
  set status = v_to, status_reason = case when v_to = 'active' then null else v_reason end
  where id = p_creator;
  insert into public.creator_account_events (creator_id, from_status, to_status, note, created_by)
  values (p_creator, v_creator.status, v_to, v_reason, (select auth.uid()));
end;
$$;
revoke execute on function public.set_creator_status(uuid, text, text) from public, anon;
grant execute on function public.set_creator_status(uuid, text, text) to authenticated;

-- Make a terms version (already written in the repository) the one creators must accept.
create or replace function public.publish_creator_terms(p_version text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can('creators.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.creator_terms_versions set is_current = false where is_current and version <> p_version;
  insert into public.creator_terms_versions (version, is_current, published_by)
  values (p_version, true, (select auth.uid()))
  on conflict (version) do update set is_current = true;
end;
$$;
revoke execute on function public.publish_creator_terms(text) from public, anon;
grant execute on function public.publish_creator_terms(text) to authenticated;

-- ─── 10. Row Level Security & grants ─────────────────────────────────────────
alter table public.creator_applications enable row level security;
alter table public.creator_application_events enable row level security;
alter table public.creators enable row level security;
alter table public.creator_account_events enable row level security;
alter table public.creator_terms_versions enable row level security;
alter table public.creator_terms_acceptances enable row level security;

-- No direct writes: every change goes through the RPCs above.
revoke insert, update, delete, truncate on
  public.creator_applications, public.creator_application_events, public.creators,
  public.creator_account_events, public.creator_terms_versions, public.creator_terms_acceptances
  from anon, authenticated;
revoke select on
  public.creator_applications, public.creator_application_events, public.creators,
  public.creator_account_events, public.creator_terms_acceptances
  from anon;
revoke usage on sequence public.creator_application_reference_seq from anon, authenticated;

create policy "creator_applications: reviewers read" on public.creator_applications
  for select to authenticated
  using ((select private.can('creators.applications.review')) or (select private.can('creators.manage')));
create policy "creator_applications: creator reads own" on public.creator_applications
  for select to authenticated
  using (id = (select c.application_id from public.creators c where c.id = (select auth.uid())));

create policy "creator_application_events: reviewers read" on public.creator_application_events
  for select to authenticated
  using ((select private.can('creators.applications.review')) or (select private.can('creators.manage')));

create policy "creators: staff read" on public.creators
  for select to authenticated
  using ((select private.can('creators.manage')) or (select private.can('creators.applications.review')));
create policy "creators: creator reads own" on public.creators
  for select to authenticated
  using (id = (select auth.uid()));

create policy "creator_account_events: managers read" on public.creator_account_events
  for select to authenticated
  using ((select private.can('creators.manage')));

-- Version numbers are not secret (the text is public in the repository).
create policy "creator_terms_versions: everyone reads" on public.creator_terms_versions
  for select to anon, authenticated
  using (true);

create policy "creator_terms_acceptances: managers read" on public.creator_terms_acceptances
  for select to authenticated
  using ((select private.can('creators.manage')));
create policy "creator_terms_acceptances: creator reads own" on public.creator_terms_acceptances
  for select to authenticated
  using (creator_id = (select auth.uid()));

-- ─── 11. Audit trail ─────────────────────────────────────────────────────────
create trigger audit_creator_applications after insert or update or delete on public.creator_applications
  for each row execute function audit.capture('id');
create trigger audit_creators after insert or update or delete on public.creators
  for each row execute function audit.capture('id');
create trigger audit_creator_terms_versions after insert or update or delete on public.creator_terms_versions
  for each row execute function audit.capture('version');
create trigger audit_creator_terms_acceptances after insert or update or delete on public.creator_terms_acceptances
  for each row execute function audit.capture('id');
