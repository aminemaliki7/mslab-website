-- MSLAB Creators Phase 1 — end-to-end RLS / RPC flow. LOCAL STACK ONLY (supabase start), never a
-- remote project: it inserts auth.users fixtures and overwrites private.app_config.submission_key_sha256
-- with the hash of "local-test-key". Simulates users with request.jwt.claims; everything runs in one
-- transaction and is rolled back. Run (Git Bash: prefix with MSYS_NO_PATHCONV=1):
--   docker cp tests/sql/creators_flow.sql supabase_db_<project>:/tmp/creators_flow.sql
--   docker exec supabase_db_<project> psql -U postgres -d postgres -f /tmp/creators_flow.sql
-- Expected: every check prints PASS and the run ends with "ALL CREATOR FLOW CHECKS PASSED".
\set ON_ERROR_STOP on
begin;

-- ─── helpers ────────────────────────────────────────────────────────────────
create or replace function pg_temp.as_user(p_id uuid, p_email text, p_aal text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'email', p_email, 'aal', p_aal, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create or replace function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
create or replace function pg_temp.as_postgres() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'postgres', true);
end $$;
-- Expect an error whose message contains p_expected.
create or replace function pg_temp.expect_error(p_sql text, p_expected text, p_label text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if position(p_expected in sqlerrm) > 0 or sqlstate = p_expected then
      raise notice 'PASS  %', p_label;
      return;
    end if;
    raise exception 'FAIL  % — got [%] %', p_label, sqlstate, sqlerrm;
  end;
  raise exception 'FAIL  % — no error', p_label;
end $$;
create or replace function pg_temp.check(p_ok boolean, p_label text) returns void language plpgsql as $$
begin
  if p_ok is not true then raise exception 'FAIL  %', p_label; end if;
  raise notice 'PASS  %', p_label;
end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- ─── fixtures (as postgres) ─────────────────────────────────────────────────
insert into private.app_config (key, value)
values ('submission_key_sha256', encode(extensions.digest(convert_to('local-test-key', 'UTF8'), 'sha256'), 'hex'))
on conflict (key) do update set value = excluded.value;

-- Start from "no terms published" whatever the local database holds (rolled back at the end).
delete from public.creator_terms_acceptances;
delete from public.creator_terms_versions;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000000a1', 'admin@example.com', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000a2', 'reviewer@example.com', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000c1', 'alice@example.com', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000c2', 'bob@example.com', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000c3', 'carol@example.com', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000000c9', 'outsider@example.com', 'authenticated', 'authenticated');
insert into public.admin_profiles (id, full_name, role) values
  ('00000000-0000-4000-8000-0000000000a1', 'Test Admin', 'owner'),
  ('00000000-0000-4000-8000-0000000000a2', 'Test Reviewer', 'editor');
insert into public.roles (key, name, description) values ('creator_reviewer_test', 'Creator reviewer (test)', null);
insert into public.role_permissions (role_id, permission_key)
select id, 'creators.applications.review' from public.roles where key = 'creator_reviewer_test';
insert into public.staff_roles (staff_id, role_id)
select '00000000-0000-4000-8000-0000000000a1', id from public.roles where key = 'administrator'
on conflict do nothing;
delete from public.staff_roles where staff_id = '00000000-0000-4000-8000-0000000000a2';
insert into public.staff_roles (staff_id, role_id)
select '00000000-0000-4000-8000-0000000000a2', id from public.roles where key = 'creator_reviewer_test';

select pg_temp.check((select count(*) = 2 from public.permissions where key in ('creators.applications.review', 'creators.manage')), 'both Phase 1 creator permissions exist');

-- ─── public application (anon) ──────────────────────────────────────────────
select pg_temp.as_anon();
create temp table refs (who text primary key, ref text);
grant all on refs to anon, authenticated;
insert into refs values ('alice', public.submit_creator_application(jsonb_build_object(
  'submission_id', '10000000-0000-4000-8000-000000000001', 'locale', 'ar', 'full_name', 'Alice Test', 'email', 'Alice@Example.com',
  'phone', '+212600000001', 'description', 'Illustratrice, motifs inspirés de l''artisanat du Sud marocain.',
  'social_links', '[{"network":"instagram","url":"https://instagram.com/alice"}]'::jsonb, 'portfolio_urls', '[]'::jsonb,
  'consent', true, 'ip_hash', repeat('a', 64)), 'local-test-key'));
insert into refs values ('bob', public.submit_creator_application(jsonb_build_object(
  'submission_id', '10000000-0000-4000-8000-000000000002', 'locale', 'fr', 'full_name', 'Bob Test', 'email', 'bob@example.com',
  'phone', '+212600000002', 'description', 'Photographe, je voudrais des tote bags avec mes photos.',
  'social_links', '[]'::jsonb, 'portfolio_urls', '["https://bob.example.com/portfolio"]'::jsonb,
  'consent', true, 'ip_hash', repeat('b', 64)), 'local-test-key'));
insert into refs values ('carol', public.submit_creator_application(jsonb_build_object(
  'submission_id', '10000000-0000-4000-8000-000000000003', 'locale', 'en', 'full_name', 'Carol Test', 'email', 'carol@example.com',
  'phone', '+212600000003', 'description', 'Calligrapher selling prints, interested in hoodies and mugs.',
  'social_links', '[{"network":"tiktok","url":"https://tiktok.com/@carol"}]'::jsonb, 'portfolio_urls', '[]'::jsonb,
  'consent', true, 'ip_hash', repeat('c', 64)), 'local-test-key'));
select pg_temp.check((select bool_and(ref ~ '^CRE-\d{4}-\d{6}$') from refs), 'references use the CRE- format');
select pg_temp.check(public.submit_creator_application(jsonb_build_object(
  'submission_id', '10000000-0000-4000-8000-000000000001', 'locale', 'ar', 'full_name', 'Alice Test', 'email', 'alice@example.com',
  'phone', '+212600000001', 'description', 'Illustratrice, motifs inspirés de l''artisanat du Sud marocain.',
  'social_links', '[{"network":"instagram","url":"https://instagram.com/alice"}]'::jsonb, 'portfolio_urls', '[]'::jsonb,
  'consent', true, 'ip_hash', repeat('a', 64)), 'local-test-key') = (select ref from refs where who = 'alice'), 'retry with the same submission id returns the same reference');
select pg_temp.expect_error($q$select public.submit_creator_application(jsonb_build_object(
  'submission_id', gen_random_uuid(), 'locale', 'fr', 'full_name', 'Alice Again', 'email', 'alice@example.com',
  'phone', '+212600000001', 'description', 'Second application while the first one is still open.',
  'social_links', '[{"network":"instagram","url":"https://instagram.com/alice2"}]'::jsonb, 'portfolio_urls', '[]'::jsonb,
  'consent', true, 'ip_hash', repeat('d', 64)), 'local-test-key')$q$, 'duplicate_application', 'one open application per e-mail');
select pg_temp.expect_error($q$select public.submit_creator_application(jsonb_build_object(
  'submission_id', gen_random_uuid(), 'locale', 'fr', 'full_name', 'No Links', 'email', 'nolinks@example.com',
  'phone', '+212600000009', 'description', 'Application without any link to the applicant work.',
  'social_links', '[]'::jsonb, 'portfolio_urls', '[]'::jsonb, 'consent', true, 'ip_hash', repeat('e', 64)), 'local-test-key')$q$, 'has_work', 'an application needs at least one link');
select pg_temp.expect_error($q$select public.submit_creator_application(jsonb_build_object(
  'submission_id', gen_random_uuid(), 'locale', 'fr', 'full_name', 'Bad Link', 'email', 'badlink@example.com',
  'phone', '+212600000008', 'description', 'Application with a javascript: link that must be refused.',
  'social_links', '[{"network":"website","url":"javascript:alert(1)"}]'::jsonb, 'portfolio_urls', '[]'::jsonb, 'consent', true, 'ip_hash', repeat('f', 64)), 'local-test-key')$q$, 'check', 'non-https links are refused');
select pg_temp.expect_error($q$select public.submit_creator_application('{}'::jsonb, 'wrong-key')$q$, 'forbidden', 'wrong submission key is refused');
-- Rate limit: 3 applications per IP hash per hour.
select public.submit_creator_application(jsonb_build_object('submission_id', gen_random_uuid(), 'locale', 'fr', 'full_name', 'Rate ' || n,
  'email', 'rate' || n || '@example.com', 'phone', '+21260000010' || n, 'description', 'Rate limit test application number ' || n || ' from one IP.',
  'social_links', '[{"network":"website","url":"https://rate.example.com"}]'::jsonb, 'portfolio_urls', '[]'::jsonb, 'consent', true,
  'ip_hash', repeat('9', 64)), 'local-test-key') from generate_series(1, 3) as n;
select pg_temp.expect_error($q$select public.submit_creator_application(jsonb_build_object('submission_id', gen_random_uuid(), 'locale', 'fr', 'full_name', 'Rate 4',
  'email', 'rate4@example.com', 'phone', '+212600000104', 'description', 'Rate limit test application number 4 from one IP.',
  'social_links', '[{"network":"website","url":"https://rate.example.com"}]'::jsonb, 'portfolio_urls', '[]'::jsonb, 'consent', true,
  'ip_hash', repeat('9', 64)), 'local-test-key')$q$, 'rate_limited', 'fourth application from one IP within an hour is refused');

-- Visitors: tracking works with reference + e-mail; tables stay closed.
select pg_temp.check((public.track_creator_application((select ref from refs where who = 'alice'), ' ALICE@example.com ', 'local-test-key', repeat('1', 64)) ->> 'status') = 'pending', 'tracking finds the application (e-mail case-insensitive)');
select pg_temp.check(public.track_creator_application((select ref from refs where who = 'alice'), 'bob@example.com', 'local-test-key', repeat('1', 64)) is null, 'tracking with another e-mail finds nothing');
select pg_temp.expect_error($q$select count(*) from public.creator_applications$q$, '42501', 'anon has no read access to applications');
select pg_temp.expect_error($q$select count(*) from public.creators$q$, '42501', 'anon has no read access to creators');
select pg_temp.check(public.creator_sign_in_allowed('alice@example.com', 'local-test-key') = false, 'pending applicant cannot get a sign-in code');
select pg_temp.expect_error($q$insert into public.creator_applications (full_name) values ('x')$q$, '42501', 'anon cannot insert applications directly');
select pg_temp.expect_error($q$select public.review_creator_application((select id from public.creator_applications limit 1), 'approve')$q$, '42501', 'anon cannot review');
select pg_temp.expect_error($q$select public.my_creator_access()$q$, '42501', 'anon cannot call my_creator_access');

-- ─── staff review ───────────────────────────────────────────────────────────
select pg_temp.as_postgres();
create temp table ids as select r.who, a.id from refs r join public.creator_applications a on a.reference = r.ref;
grant all on ids to anon, authenticated;

-- Reviewer without MFA (aal1) is refused.
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a2', 'reviewer@example.com', 'aal1');
select pg_temp.expect_error($q$select public.review_creator_application((select id from ids where who = 'alice'), 'approve')$q$, 'forbidden', 'reviewer without MFA cannot review');
select pg_temp.check((select count(*) = 0 from public.creator_applications), 'reviewer without MFA reads no applications');

-- Reviewer with MFA.
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a2', 'reviewer@example.com', 'aal2');
select pg_temp.check((select count(*) >= 3 from public.creator_applications), 'reviewer with MFA reads applications');
select pg_temp.check(public.review_creator_application((select id from ids where who = 'alice'), 'start_review') = 'under_review', 'start review');
select pg_temp.expect_error($q$select public.review_creator_application((select id from ids where who = 'alice'), 'start_review')$q$, 'invalid_transition', 'cannot start review twice');
select pg_temp.check(public.review_creator_application((select id from ids where who = 'alice'), 'approve') = 'approved', 'approve from under_review');
select pg_temp.check(public.review_creator_application((select id from ids where who = 'carol'), 'approve') = 'approved', 'approve directly from pending');
select pg_temp.expect_error($q$select public.review_creator_application((select id from ids where who = 'bob'), 'reject', 'no')$q$, 'reason_required', 'rejection needs a reason');
select pg_temp.check(public.review_creator_application((select id from ids where who = 'bob'), 'reject', 'Portfolio inaccessible, merci de renvoyer un lien public.') = 'rejected', 'reject with a reason');
select pg_temp.expect_error($q$select public.review_creator_application((select id from ids where who = 'bob'), 'approve')$q$, 'invalid_transition', 'decisions are final');
select pg_temp.expect_error($q$select public.review_creator_application(gen_random_uuid(), 'approve')$q$, 'not_found', 'unknown application');
select pg_temp.expect_error($q$select public.review_creator_application((select id from ids where who = 'carol'), 'delete')$q$, 'invalid_payload', 'unknown action');
select pg_temp.expect_error($q$select public.set_creator_status('00000000-0000-4000-8000-0000000000c1', 'blocked', 'test reason')$q$, 'forbidden', 'reviewer cannot manage accounts');
select pg_temp.expect_error($q$select public.publish_creator_terms('2026-12-04')$q$, 'forbidden', 'reviewer cannot publish terms');
select pg_temp.expect_error($q$update public.creator_applications set status = 'approved' where id = (select id from ids where who = 'bob')$q$, '42501', 'no direct status update');
select pg_temp.check((select count(*) = 0 from public.creator_account_events), 'reviewer reads no account events');

select pg_temp.as_anon();
select pg_temp.check((public.track_creator_application((select ref from refs where who = 'bob'), 'bob@example.com', 'local-test-key', repeat('2', 64)) ->> 'rejection_reason') like 'Portfolio%', 'rejected applicant sees the reason');
select pg_temp.check(public.creator_sign_in_allowed('ALICE@example.com', 'local-test-key'), 'approved applicant can get a sign-in code');
select pg_temp.check(public.creator_sign_in_allowed('bob@example.com', 'local-test-key') = false, 'rejected applicant cannot');
-- A rejected applicant may apply again.
select pg_temp.check(public.submit_creator_application(jsonb_build_object('submission_id', gen_random_uuid(), 'locale', 'fr', 'full_name', 'Bob Test',
  'email', 'bob@example.com', 'phone', '+212600000002', 'description', 'Nouvelle candidature avec un portfolio public cette fois.',
  'social_links', '[]'::jsonb, 'portfolio_urls', '["https://bob.example.com/public"]'::jsonb, 'consent', true, 'ip_hash', repeat('3', 64)), 'local-test-key') ~ '^CRE-', 'rejected applicant can apply again');

-- ─── account claim ──────────────────────────────────────────────────────────
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c9', 'outsider@example.com', 'aal1');
select pg_temp.check((public.my_creator_access() ->> 'state') = 'not_creator', 'outsider: not_creator');
select pg_temp.expect_error($q$select public.creator_claim_account()$q$, 'forbidden', 'outsider cannot claim');
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c2', 'bob@example.com', 'aal1');
select pg_temp.expect_error($q$select public.creator_claim_account()$q$, 'forbidden', 'rejected applicant cannot claim');
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1', 'alice@example.com', 'aal2');
select pg_temp.expect_error($q$select public.creator_claim_account()$q$, 'forbidden', 'a staff account is never turned into a creator');
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c1', 'alice@example.com', 'aal1');
select pg_temp.check(public.creator_claim_account() = '00000000-0000-4000-8000-0000000000c1', 'approved creator claims the account');
select pg_temp.check(public.creator_claim_account() = '00000000-0000-4000-8000-0000000000c1', 'claim is idempotent');
select pg_temp.check((public.my_creator_access() ->> 'state') = 'terms_unavailable', 'no terms published yet: terms_unavailable');
select pg_temp.expect_error($q$select public.creator_update_profile('Alice', 'alice', null, '[]'::jsonb)$q$, 'forbidden', 'profile locked until terms are accepted');
select pg_temp.expect_error($q$select public.creator_accept_terms('2026-12-04', 'ar', repeat('a', 64), null)$q$, 'terms_outdated', 'cannot accept an unpublished version');
select pg_temp.check((select count(*) = 1 from public.creators), 'creator reads only their own row');
select pg_temp.check((select count(*) = 1 from public.creator_applications), 'creator reads only their own application');
select pg_temp.expect_error($q$update public.creators set status = 'active', display_name = 'Hacked' where id = '00000000-0000-4000-8000-0000000000c1'$q$, '42501', 'creator cannot update their row directly');

-- ─── terms ──────────────────────────────────────────────────────────────────
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1', 'admin@example.com', 'aal2');
select public.publish_creator_terms('2026-12-04');
select pg_temp.check((select count(*) = 1 from public.creator_terms_versions where is_current), 'one current terms version');
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c1', 'alice@example.com', 'aal1');
select pg_temp.check((public.my_creator_access() ->> 'state') = 'needs_terms', 'published terms: needs_terms');
select pg_temp.expect_error($q$select public.creator_accept_terms('2026-01-01', 'ar', repeat('a', 64), null)$q$, 'terms_outdated', 'wrong version refused');
select public.creator_accept_terms('2026-12-04', 'ar', repeat('A', 64), repeat('4', 64));
select public.creator_accept_terms('2026-12-04', 'ar', repeat('a', 64), null);
select pg_temp.check((public.my_creator_access() ->> 'state') = 'active', 'accepted: active');
select pg_temp.check((select count(*) = 1 from public.creator_terms_acceptances), 'acceptance stored once');

-- ─── profile ────────────────────────────────────────────────────────────────
select public.creator_update_profile('Alice Atlas', 'atlas', 'Motifs du Sud.', '[{"network":"instagram","url":"https://instagram.com/alice"}]'::jsonb);
select pg_temp.check((select slug = 'atlas' and display_name = 'Alice Atlas' from public.creators), 'profile saved');
select pg_temp.expect_error($q$select public.creator_update_profile('Alice', 'admin', null, '[]'::jsonb)$q$, 'check', 'reserved slug refused');
select pg_temp.expect_error($q$select public.creator_update_profile('Alice', 'Bad Slug', null, '[]'::jsonb)$q$, 'check', 'malformed slug refused');
select public.creator_update_profile('Alice Atlas', '', null, '[]'::jsonb);
select pg_temp.check((select slug is null from public.creators), 'empty slug clears the address');
select public.creator_update_profile('Alice Atlas', 'atlas', null, '[]'::jsonb);

-- Carol claims and tries to take the same address.
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c3', 'carol@example.com', 'aal1');
select public.creator_claim_account();
select public.creator_accept_terms('2026-12-04', 'en', repeat('b', 64), null);
select pg_temp.expect_error($q$select public.creator_update_profile('Carol', 'atlas', null, '[]'::jsonb)$q$, '23505', 'store address is unique');

-- New terms version: everyone must accept again.
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1', 'admin@example.com', 'aal2');
select public.publish_creator_terms('2026-12-20');
select pg_temp.check((select count(*) = 1 from public.creator_terms_versions where is_current), 'still one current version');
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c1', 'alice@example.com', 'aal1');
select pg_temp.check((public.my_creator_access() ->> 'state') = 'needs_terms', 'new version: needs_terms again');
select pg_temp.expect_error($q$select public.creator_update_profile('Alice', 'atlas', null, '[]'::jsonb)$q$, 'forbidden', 'profile locked until the new version is accepted');
select public.creator_accept_terms('2026-12-20', 'ar', repeat('c', 64), null);

-- ─── account status ─────────────────────────────────────────────────────────
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1', 'admin@example.com', 'aal2');
select pg_temp.check((select count(*) = 2 from public.creators where id in ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000c3')), 'manager reads every creator (both fixtures)');
select pg_temp.expect_error($q$select public.set_creator_status('00000000-0000-4000-8000-0000000000c1', 'suspended', '')$q$, 'reason_required', 'suspension needs a reason');
select pg_temp.expect_error($q$select public.set_creator_status('00000000-0000-4000-8000-0000000000c1', 'deleted', 'whatever reason')$q$, 'invalid_payload', 'unknown status');
select public.set_creator_status('00000000-0000-4000-8000-0000000000c1', 'suspended', 'Vérification en cours.');
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c1', 'alice@example.com', 'aal1');
select pg_temp.check((public.my_creator_access() ->> 'state') = 'suspended' and (public.my_creator_access() ->> 'status_reason') = 'Vérification en cours.', 'suspended creator sees the reason');
select pg_temp.expect_error($q$select public.creator_update_profile('Alice', 'atlas', null, '[]'::jsonb)$q$, 'forbidden', 'suspended creator cannot edit');
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1', 'admin@example.com', 'aal2');
select public.set_creator_status('00000000-0000-4000-8000-0000000000c1', 'blocked', 'Contenu contrefait.');
select pg_temp.as_anon();
select pg_temp.check(public.creator_sign_in_allowed('alice@example.com', 'local-test-key') = false, 'blocked creator cannot get a sign-in code');
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c1', 'alice@example.com', 'aal1');
select pg_temp.check((public.my_creator_access() ->> 'state') = 'blocked', 'blocked state');
select pg_temp.expect_error($q$select public.creator_claim_account()$q$, 'forbidden', 'blocked creator cannot claim again');
select pg_temp.expect_error($q$select public.creator_accept_terms('2026-12-20', 'ar', repeat('a', 64), null)$q$, 'forbidden', 'blocked creator cannot accept terms');
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1', 'admin@example.com', 'aal2');
select public.set_creator_status('00000000-0000-4000-8000-0000000000c1', 'active', null);
select pg_temp.check((select status = 'active' and status_reason is null from public.creators where id = '00000000-0000-4000-8000-0000000000c1'), 'reactivation clears the reason');
select pg_temp.check((select count(*) = 4 from public.creator_account_events where creator_id = '00000000-0000-4000-8000-0000000000c1'), 'account history: claimed, suspended, blocked, active');

-- ─── audit trail ────────────────────────────────────────────────────────────
select pg_temp.as_postgres();
select pg_temp.check((select count(*) > 0 from audit.log where table_name = 'creator_applications'), 'applications are audited');
select pg_temp.check((select count(*) > 0 from audit.log where table_name = 'creators'), 'creator accounts are audited');
select pg_temp.check((select count(*) > 0 from audit.log where table_name = 'creator_terms_acceptances'), 'acceptances are audited');

\echo 'ALL CREATOR FLOW CHECKS PASSED'
rollback;
