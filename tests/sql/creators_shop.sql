-- MSLAB Creators shop (migration 20261206100000) — RLS / RPC checks. LOCAL STACK ONLY (supabase
-- start), never a remote project: it inserts auth.users fixtures, Studio options and prices, and
-- overwrites private.app_config.submission_key_sha256. Everything runs in one transaction and is
-- rolled back. Run like tests/sql/creators_flow.sql (docker cp + psql -f).
-- Expected: every check prints PASS and the run ends with "ALL CREATOR SHOP CHECKS PASSED".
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

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-0000000005a1', 'shop-admin@example.com', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000005c1', 'shop-alice@example.com', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000005c2', 'shop-bob@example.com', 'authenticated', 'authenticated');
insert into public.admin_profiles (id, full_name, role) values ('00000000-0000-4000-8000-0000000005a1', 'Shop Admin', 'owner');
insert into public.staff_roles (staff_id, role_id)
select '00000000-0000-4000-8000-0000000005a1', id from public.roles where key = 'administrator' on conflict do nothing;

insert into public.creator_applications (id, submission_id, full_name, email, phone, description, social_links, consent, status, reviewed_at)
values
  ('00000000-0000-4000-8000-00000000a001', gen_random_uuid(), 'Shop Alice', 'shop-alice@example.com', '+212600000001',
   'Fixture application for the shop checks, long enough.', '[{"network":"instagram","url":"https://instagram.com/example"}]', true, 'approved', now()),
  ('00000000-0000-4000-8000-00000000a002', gen_random_uuid(), 'Shop Bob', 'shop-bob@example.com', '+212600000002',
   'Fixture application for the shop checks, long enough.', '[{"network":"instagram","url":"https://instagram.com/example"}]', true, 'approved', now());
insert into public.creators (id, application_id, display_name, slug, bio) values
  ('00000000-0000-4000-8000-0000000005c1', '00000000-0000-4000-8000-00000000a001', 'Alice Atelier', 'alice-atelier', 'Illustratrice.'),
  ('00000000-0000-4000-8000-0000000005c2', '00000000-0000-4000-8000-00000000a002', 'Bob Studio', 'bob-studio', null);
update public.creator_terms_versions set is_current = false where is_current;
insert into public.creator_terms_versions (version, is_current) values ('2099-01-01', true);
insert into public.creator_terms_acceptances (creator_id, version, locale, text_sha256)
values ('00000000-0000-4000-8000-0000000005c1', '2099-01-01', 'fr', repeat('a', 64)),
       ('00000000-0000-4000-8000-0000000005c2', '2099-01-01', 'fr', repeat('b', 64));

-- Studio options (T-shirt: white, M, L; mug: one colour) and prices (T-shirt 100, L 110).
insert into public.studio_options (id, product_key, kind, name_fr, hex) values
  ('00000000-0000-4000-8000-0000000000f1', 'tshirt', 'color', 'Blanc', '#FFFFFF'),
  ('00000000-0000-4000-8000-0000000000f4', 'mug', 'color', 'Blanc mug', '#FFFFFF');
insert into public.studio_options (id, product_key, kind, name_fr) values
  ('00000000-0000-4000-8000-0000000000f2', 'tshirt', 'size', 'M'),
  ('00000000-0000-4000-8000-0000000000f3', 'tshirt', 'size', 'L');
insert into public.marketplace_prices (product_key, size_option_id, price) values
  ('tshirt', null, 100), ('tshirt', '00000000-0000-4000-8000-0000000000f3', 110);

-- Alice: one published T-shirt (2 variants), one draft. Bob: one published T-shirt.
insert into public.creator_products (id, creator_id, product_key, slug, title_fr, description_fr) values
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000005c1', 'tshirt', 'zellige', 'Zellige', 'Motif zellige.'),
  ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000005c1', 'tshirt', 'brouillon', 'Brouillon', null),
  ('00000000-0000-4000-8000-0000000000b3', '00000000-0000-4000-8000-0000000005c2', 'tshirt', 'bob-tee', 'Bob tee', null);
insert into public.creator_product_revisions (id, product_id, number, design, artwork_paths, submitted_at) values
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000b1', 1,
   '{"version":1,"product":"tshirt","layers":[{"id":"t1","kind":"text","view":"front","x":0.5,"y":0.4,"w":0.8,"aspect":0.3,"rotation":0,"text":"ZELLIGE","font":"jost","color":"#0E1A2B"},{"id":"i1","kind":"image","view":"front","x":0.5,"y":0.7,"w":0.4,"aspect":1,"rotation":0,"file":{"name":"secret-original.png","type":"image/png","width":10,"height":10}}]}',
   '{00000000-0000-4000-8000-0000000005c1/secret-original.png}', now()),
  ('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000b2', 1, '{"version":1,"layers":[]}', '{}', null),
  ('00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000b3', 1, '{"version":1,"layers":[]}', '{}', now());
insert into public.creator_product_variants (id, revision_id, color_option_id, size_option_id) values
  ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000f2'),
  ('00000000-0000-4000-8000-0000000000e2', '00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000f3'),
  ('00000000-0000-4000-8000-0000000000e3', '00000000-0000-4000-8000-0000000000d3', null, null);
update public.creator_products set status = 'published', published_revision_id = '00000000-0000-4000-8000-0000000000d1', published_at = now() - interval '1 day'
where id = '00000000-0000-4000-8000-0000000000b1';
update public.creator_products set status = 'published', published_revision_id = '00000000-0000-4000-8000-0000000000d3', published_at = now()
where id = '00000000-0000-4000-8000-0000000000b3';
insert into public.creator_links (id, creator_id, product_id, code) values
  ('00000000-0000-4000-8000-0000000001a1', '00000000-0000-4000-8000-0000000005c1', null, 'alice234'),
  ('00000000-0000-4000-8000-0000000001a2', '00000000-0000-4000-8000-0000000005c1', '00000000-0000-4000-8000-0000000000b1', 'zellige2'),
  ('00000000-0000-4000-8000-0000000001a3', '00000000-0000-4000-8000-0000000005c2', null, 'bobbob23');
update public.creator_links set is_active = false where code = 'bobbob23';

-- ─── integrity (as postgres) ────────────────────────────────────────────────
select pg_temp.expect_error($q$update public.creator_product_revisions set design = '{"version":1,"layers":[]}' where id = '00000000-0000-4000-8000-0000000000d1'$q$,
  'revision_frozen', 'a submitted revision cannot change');
select pg_temp.expect_error($q$insert into public.creator_product_variants (revision_id, color_option_id) values ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000f4')$q$,
  'invalid_color', 'a variant cannot use another product''s colour');
select pg_temp.expect_error($q$insert into public.creator_product_variants (revision_id, color_option_id) values ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000f2')$q$,
  'invalid_color', 'a size is not a colour');
select pg_temp.expect_error($q$insert into public.creator_product_variants (revision_id, color_option_id, size_option_id) values ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000f2')$q$,
  '23505', 'a colour × size pair exists once per revision');
select pg_temp.expect_error($q$insert into public.marketplace_prices (product_key, price) values ('tshirt', 120)$q$,
  '23505', 'one open price per product and size');
select pg_temp.expect_error($q$update public.creator_products set published_revision_id = '00000000-0000-4000-8000-0000000000d3' where id = '00000000-0000-4000-8000-0000000000b1'$q$,
  '23503', 'a product publishes only its own revision');
select pg_temp.expect_error($q$update public.creator_products set status = 'published' where id = '00000000-0000-4000-8000-0000000000b2'$q$,
  'creator_products_published', 'published needs a revision');
select pg_temp.expect_error($q$insert into public.creator_links (creator_id, product_id, code) values ('00000000-0000-4000-8000-0000000005c2', '00000000-0000-4000-8000-0000000000b1', 'stolen23')$q$,
  '23503', 'a link points only to the creator''s own product');

-- ─── visitor (anon) ─────────────────────────────────────────────────────────
select pg_temp.as_anon();
select pg_temp.check(jsonb_array_length(public.shop_creators()) = 2, 'two creators with published products');
select pg_temp.check((public.shop_creators() -> 0 ->> 'slug') = 'bob-studio', 'newest activity first');
select pg_temp.check(jsonb_array_length(public.shop_products(10)) = 2, 'drafts are not listed');
select pg_temp.check((public.shop_creator('ALICE-ATELIER') ->> 'name') = 'Alice Atelier', 'creator page by slug (case-insensitive)');
select pg_temp.check(jsonb_array_length(public.shop_creator('alice-atelier') -> 'products') = 1, 'creator page lists published products only');
select pg_temp.check(public.shop_creator('nobody') is null, 'unknown creator: null');
select pg_temp.check(public.shop_product('alice-atelier', 'brouillon') is null, 'draft product page: null');
select pg_temp.check(public.shop_product('bob-studio', 'zellige') is null, 'product under another creator: null');
select pg_temp.check(jsonb_array_length(public.shop_product('alice-atelier', 'zellige') -> 'variants') = 2, 'product page has its variants');
select pg_temp.check((public.shop_product('alice-atelier', 'zellige') ->> 'priceFrom')::numeric = 100, 'price from = lowest variant price');
select pg_temp.check((select bool_and(((v ->> 'price')::numeric = 100) = (v -> 'size' -> 'name' ->> 'fr' = 'M'))
                      from jsonb_array_elements(public.shop_product('alice-atelier', 'zellige') -> 'variants') v), 'size L uses its own price (110), M the product price (100)');
select pg_temp.check((public.shop_product('alice-atelier', 'zellige') -> 'preview' -> 0 ->> 'text') = 'ZELLIGE', 'preview carries text layers');
select pg_temp.check(position('secret-original' in public.shop_product('alice-atelier', 'zellige')::text) = 0, 'no private file name in public data');
select pg_temp.check((public.shop_product('bob-studio', 'bob-tee') ->> 'priceFrom')::numeric = 100, 'variant without size uses the product price');

select pg_temp.check((public.shop_cart_quote('[{"variantId":"00000000-0000-4000-8000-0000000000e1","quantity":2},{"variantId":"00000000-0000-4000-8000-0000000000e2","quantity":1}]') ->> 'subtotal')::numeric = 310,
  'cart subtotal computed by the server (2 × 100 + 110)');
select pg_temp.check((public.shop_cart_quote('[{"variantId":"00000000-0000-4000-8000-000000000999","quantity":1}]') -> 'lines' -> 0 ->> 'available') = 'false', 'unknown variant: unavailable');
select pg_temp.expect_error($q$select public.shop_cart_quote('[{"variantId":"00000000-0000-4000-8000-0000000000e1","quantity":0}]')$q$, 'invalid_payload', 'quantity must be at least 1');
select pg_temp.expect_error($q$select public.shop_cart_quote('[{"variantId":"nope","quantity":1}]')$q$, 'invalid_payload', 'variant id must be a uuid');

select pg_temp.expect_error($q$select * from public.creator_products$q$, '42501', 'visitors cannot read product tables');
select pg_temp.expect_error($q$select * from public.marketplace_prices$q$, '42501', 'visitors cannot read the price table');
select pg_temp.expect_error($q$select * from public.creator_link_clicks$q$, '42501', 'visitors cannot read clicks');
select pg_temp.expect_error($q$insert into public.creator_link_clicks (link_id, creator_id) values ('00000000-0000-4000-8000-0000000001a1', '00000000-0000-4000-8000-0000000005c1')$q$, '42501', 'visitors cannot write clicks');
select pg_temp.expect_error($q$select public.creator_shop_overview()$q$, '42501', 'visitors have no creator overview');

-- Tracking links.
select pg_temp.check((public.record_creator_link_click('ALICE234', repeat('1', 64), 'local-test-key') ->> 'creatorSlug') = 'alice-atelier', 'main link leads to the creator');
select pg_temp.check((public.record_creator_link_click('zellige2', repeat('1', 64), 'local-test-key') ->> 'productSlug') = 'zellige', 'product link leads to the product');
select pg_temp.check((public.record_creator_link_click('zellige2', repeat('1', 64), 'local-test-key') ->> 'days') = '30', 'attribution window from settings');
select pg_temp.check(public.record_creator_link_click('bobbob23', repeat('1', 64), 'local-test-key') is null, 'disabled link: null');
select pg_temp.check(public.record_creator_link_click('unknown1', repeat('1', 64), 'local-test-key') is null, 'unknown link: null');
select pg_temp.expect_error($q$select public.record_creator_link_click('alice234', repeat('1', 64), 'wrong')$q$, 'forbidden', 'wrong submission key refused');
select public.record_creator_link_click('alice234', repeat('2', 64), 'local-test-key') from generate_series(1, 60);
select pg_temp.check((public.record_creator_link_click('alice234', repeat('2', 64), 'local-test-key') ->> 'clickId') is null, 'over 60 clicks in 10 min from one IP: not recorded');
select pg_temp.check((public.record_creator_link_click('alice234', repeat('2', 64), 'local-test-key') ->> 'creatorSlug') = 'alice-atelier', '… but the visitor is still sent on');

-- ─── creator ────────────────────────────────────────────────────────────────
select pg_temp.as_user('00000000-0000-4000-8000-0000000005c1', 'shop-alice@example.com', 'aal1');
select pg_temp.check((select count(*) = 2 from public.creator_products), 'creator reads own products, drafts included');
select pg_temp.check((select count(*) = 2 from public.creator_product_revisions), 'creator reads own revisions only');
select pg_temp.check((select count(*) = 2 from public.creator_product_variants), 'creator reads own variants only');
select pg_temp.check((select count(*) = 2 from public.creator_links), 'creator reads own links only');
select pg_temp.check((select count(*) = 0 from public.creator_link_clicks), 'creator cannot read raw clicks');
select pg_temp.check((select count(*) = 0 from public.marketplace_prices), 'creator cannot read the price table');
select pg_temp.check((public.creator_shop_overview() -> 'links' -> 0 ->> 'clicksTotal')::int = 61, 'overview counts main-link clicks');
select pg_temp.check(jsonb_array_length(public.creator_shop_overview() -> 'products') = 2, 'overview lists every own product');
select pg_temp.expect_error($q$update public.creator_products set title_fr = 'Hack' where id = '00000000-0000-4000-8000-0000000000b3'$q$, '42501', 'creator cannot write directly');

select pg_temp.as_user('00000000-0000-4000-8000-0000000005c2', 'shop-bob@example.com', 'aal1');
select pg_temp.check((select count(*) = 1 from public.creator_products), 'another creator sees only their own product');
select pg_temp.check(jsonb_array_length(public.creator_shop_overview() -> 'links') = 1, 'overview keeps an existing main link (even disabled)');

-- Overview creates the main link when missing.
select pg_temp.as_postgres();
delete from public.creator_links where creator_id = '00000000-0000-4000-8000-0000000005c2';
select pg_temp.as_user('00000000-0000-4000-8000-0000000005c2', 'shop-bob@example.com', 'aal1');
select pg_temp.check((public.creator_shop_overview() -> 'links' -> 0 ->> 'code') ~ '^[a-z0-9]{8}$', 'main link created on first overview');

-- ─── staff ──────────────────────────────────────────────────────────────────
select pg_temp.as_user('00000000-0000-4000-8000-0000000005a1', 'shop-admin@example.com', 'aal2');
select pg_temp.check((select count(*) >= 3 from public.creator_products), 'staff read every product');
select pg_temp.check((select count(*) >= 2 from public.marketplace_prices), 'staff read prices');
select pg_temp.check((select count(*) >= 63 from public.creator_link_clicks), 'staff read clicks');
select pg_temp.as_user('00000000-0000-4000-8000-0000000005a1', 'shop-admin@example.com', 'aal1');
select pg_temp.check((select count(*) = 0 from public.creator_products where creator_id <> '00000000-0000-4000-8000-0000000005a1'), 'staff without MFA read nothing');

-- ─── suspension hides everything ────────────────────────────────────────────
select pg_temp.as_postgres();
update public.creators set status = 'suspended', status_reason = 'Fixture suspension' where id = '00000000-0000-4000-8000-0000000005c1';
select pg_temp.as_anon();
select pg_temp.check(public.shop_creator('alice-atelier') is null, 'suspended creator: page gone');
select pg_temp.check(public.shop_product('alice-atelier', 'zellige') is null, 'suspended creator: product gone');
select pg_temp.check((public.shop_cart_quote('[{"variantId":"00000000-0000-4000-8000-0000000000e1","quantity":1}]') -> 'lines' -> 0 ->> 'available') = 'false', 'suspended creator: cart line unavailable');
select pg_temp.check(public.record_creator_link_click('alice234', repeat('3', 64), 'local-test-key') is null, 'suspended creator: links stop');
select pg_temp.as_postgres();
update public.creators set status = 'active', status_reason = null where id = '00000000-0000-4000-8000-0000000005c1';
update public.creator_products set status = 'paused' where id = '00000000-0000-4000-8000-0000000000b1';
select pg_temp.as_anon();
select pg_temp.check(public.shop_product('alice-atelier', 'zellige') is null, 'paused product: page gone');
select pg_temp.check(jsonb_array_length(public.shop_creators()) = 1, 'creator without published products is not listed');

\echo 'ALL CREATOR SHOP CHECKS PASSED'
rollback;
