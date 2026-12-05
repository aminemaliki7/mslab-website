-- MSLAB Creators shop — DEMO DATA for a LOCAL stack only (supabase start). Fictional creators,
-- products and prices so the shop pages can be looked at before MSLAB provides real ones
-- (decisions D6/D7). It COMMITS. It refuses to run on a database that holds real sales.
--
-- Prices are the specification's illustrative figures, not MSLAB prices. Build the site with
-- NEXT_PUBLIC_SHOP_DEMO=true so every shop page says so.
-- Run: docker cp + psql -f (see tests/sql/creators_flow.sql). Re-running it is safe.
\set ON_ERROR_STOP on
begin;

do $$
begin
  if exists (select 1 from public.business_sales) or exists (select 1 from public.quotation_requests) then
    raise exception 'refusing to seed demo data: this database holds real orders or requests';
  end if;
end $$;

-- ─── Studio options (demo) ───────────────────────────────────────────────────
insert into public.studio_options (id, product_key, kind, name_fr, name_ar, name_en, hex, sort_order) values
  ('d0000000-0000-4000-8000-000000000101', 'tshirt', 'color', 'Blanc', 'أبيض', 'White', '#FFFFFF', 1),
  ('d0000000-0000-4000-8000-000000000201', 'hoodie', 'color', 'Noir', 'أسود', 'Black', '#1B1B1B', 1),
  ('d0000000-0000-4000-8000-000000000301', 'tote', 'color', 'Kraft', 'كرافت', 'Kraft', '#C8A27A', 1),
  ('d0000000-0000-4000-8000-000000000401', 'mug', 'color', 'Blanc', 'أبيض', 'White', '#FFFFFF', 1)
on conflict (id) do nothing;
insert into public.studio_options (id, product_key, kind, name_fr, name_ar, name_en, sort_order) values
  ('d0000000-0000-4000-8000-000000000111', 'tshirt', 'size', 'S', 'S', 'S', 1),
  ('d0000000-0000-4000-8000-000000000112', 'tshirt', 'size', 'M', 'M', 'M', 2),
  ('d0000000-0000-4000-8000-000000000113', 'tshirt', 'size', 'L', 'L', 'L', 3),
  ('d0000000-0000-4000-8000-000000000114', 'tshirt', 'size', 'XL', 'XL', 'XL', 4),
  ('d0000000-0000-4000-8000-000000000211', 'hoodie', 'size', 'S', 'S', 'S', 1),
  ('d0000000-0000-4000-8000-000000000212', 'hoodie', 'size', 'M', 'M', 'M', 2),
  ('d0000000-0000-4000-8000-000000000213', 'hoodie', 'size', 'L', 'L', 'L', 3),
  ('d0000000-0000-4000-8000-000000000214', 'hoodie', 'size', 'XL', 'XL', 'XL', 4)
on conflict (id) do nothing;

-- ─── Prices (illustrative figures from the specification) ───────────────────
insert into public.marketplace_prices (product_key, size_option_id, price)
select v.key, v.size, v.price
from (values
  ('tshirt', null::uuid, 160.00), ('hoodie', null::uuid, 280.00),
  ('hoodie', 'd0000000-0000-4000-8000-000000000214'::uuid, 300.00),
  ('tote', null::uuid, 90.00), ('mug', null::uuid, 100.00)
) as v(key, size, price)
where not exists (
  select 1 from public.marketplace_prices m
  where m.product_key = v.key and m.size_option_id is not distinct from v.size and m.effective_to is null
);

-- ─── Terms (the version in src/content/creator-terms) ───────────────────────
insert into public.creator_terms_versions (version, is_current)
select '2026-12-04', true
where not exists (select 1 from public.creator_terms_versions where is_current);

-- ─── Demo creators (cannot sign in: no password, no identity) ────────────────
insert into auth.users (id, email, aud, role) values
  ('d0000000-0000-4000-8000-0000000000c1', 'demo-nour@example.com', 'authenticated', 'authenticated'),
  ('d0000000-0000-4000-8000-0000000000c2', 'demo-atlas@example.com', 'authenticated', 'authenticated'),
  ('d0000000-0000-4000-8000-0000000000c3', 'demo-medina@example.com', 'authenticated', 'authenticated')
on conflict (id) do nothing;

insert into public.creator_applications (id, submission_id, locale, full_name, email, phone, city, description, social_links, consent, status, reviewed_at)
values
  ('d0000000-0000-4000-8000-0000000000a1', 'd0000000-0000-4000-8000-0000000001a1', 'fr', 'Nour (démo)', 'demo-nour@example.com', '+212600000101', 'Casablanca',
   'Créatrice fictive pour la démonstration locale de la boutique.', '[{"network":"instagram","url":"https://instagram.com/example"}]', true, 'approved', now()),
  ('d0000000-0000-4000-8000-0000000000a2', 'd0000000-0000-4000-8000-0000000001a2', 'ar', 'أطلس (تجريبي)', 'demo-atlas@example.com', '+212600000102', 'Marrakech',
   'Créateur fictif pour la démonstration locale de la boutique.', '[{"network":"tiktok","url":"https://tiktok.com/@example"}]', true, 'approved', now()),
  ('d0000000-0000-4000-8000-0000000000a3', 'd0000000-0000-4000-8000-0000000001a3', 'en', 'Medina (demo)', 'demo-medina@example.com', '+212600000103', 'Fès',
   'Créateur fictif pour la démonstration locale de la boutique.', '[{"network":"behance","url":"https://behance.net/example"}]', true, 'approved', now())
on conflict (id) do nothing;

insert into public.creators (id, application_id, display_name, slug, bio, social_links) values
  ('d0000000-0000-4000-8000-0000000000c1', 'd0000000-0000-4000-8000-0000000000a1', 'Nour Ateliers (démo)', 'nour-ateliers',
   'Créatrice fictive (démonstration). Motifs inspirés du zellige et de la céramique de Fès.',
   '[{"network":"instagram","url":"https://instagram.com/example"}]'),
  ('d0000000-0000-4000-8000-0000000000c2', 'd0000000-0000-4000-8000-0000000000a2', 'Atlas Studio (démo)', 'atlas-studio',
   'Créateur fictif (démonstration). Typographie arabe et paysages de l''Atlas.',
   '[{"network":"tiktok","url":"https://tiktok.com/@example"},{"network":"website","url":"https://example.com"}]'),
  ('d0000000-0000-4000-8000-0000000000c3', 'd0000000-0000-4000-8000-0000000000a3', 'Medina Lines (demo)', 'medina-lines',
   'Fictional creator (demo). Line drawings of old medinas.',
   '[{"network":"behance","url":"https://behance.net/example"}]')
on conflict (id) do nothing;

insert into public.creator_terms_acceptances (creator_id, version, locale, text_sha256)
select c.id, v.version, 'fr', repeat('0', 64)
from public.creators c cross join public.creator_terms_versions v
where v.is_current and c.id in ('d0000000-0000-4000-8000-0000000000c1', 'd0000000-0000-4000-8000-0000000000c2', 'd0000000-0000-4000-8000-0000000000c3')
on conflict do nothing;

-- ─── Demo products: one published revision each, text-only designs ───────────
create temp table demo_products (
  n int, creator uuid, key text, slug text, title_fr text, title_ar text, title_en text,
  desc_fr text, desc_ar text, desc_en text, text text, color text, x numeric, y numeric, w numeric, days int
) on commit drop;
insert into demo_products values
  (1, 'd0000000-0000-4000-8000-0000000000c1', 'tshirt', 'zellige-bleu', 'T-shirt Zellige bleu', 'تيشيرت الزليج الأزرق', 'Blue Zellige T-shirt',
   'Démo : motif zellige imprimé sur la poitrine.', 'تجريبي: نقش الزليج على الصدر.', 'Demo: zellige pattern printed on the chest.', 'ZELLIGE', '#0B6E8A', 0.5, 0.42, 0.85, 1),
  (2, 'd0000000-0000-4000-8000-0000000000c1', 'mug', 'mug-fes', 'Mug Fès', 'كوب فاس', 'Fès mug',
   'Démo : mug imprimé, motif céramique.', 'تجريبي: كوب مطبوع بنقش الخزف.', 'Demo: printed mug with a ceramic motif.', 'FÈS', '#0B6E8A', 0.5, 0.5, 0.7, 3),
  (3, 'd0000000-0000-4000-8000-0000000000c1', 'tote', 'sac-medina', 'Sac Médina', 'حقيبة المدينة', 'Medina bag',
   'Démo : sac imprimé.', 'تجريبي: حقيبة مطبوعة.', 'Demo: printed bag.', 'MÉDINA', '#0E1A2B', 0.5, 0.45, 0.8, 6),
  (4, 'd0000000-0000-4000-8000-0000000000c2', 'hoodie', 'hoodie-atlas', 'Hoodie Atlas', 'هودي الأطلس', 'Atlas hoodie',
   'Démo : hoodie noir, typographie blanche.', 'تجريبي: هودي أسود بخط أبيض.', 'Demo: black hoodie, white lettering.', 'ATLAS', '#FFFFFF', 0.5, 0.45, 0.9, 2),
  (5, 'd0000000-0000-4000-8000-0000000000c2', 'tshirt', 'tee-darija', 'T-shirt Darija', 'تيشيرت الدارجة', 'Darija T-shirt',
   'Démo : calligraphie en darija.', 'تجريبي: خط بالدارجة.', 'Demo: Darija calligraphy.', 'مزيان', '#0E1A2B', 0.5, 0.4, 0.7, 4),
  (6, 'd0000000-0000-4000-8000-0000000000c3', 'tshirt', 'medina-lines-tee', 'T-shirt Medina Lines', 'تيشيرت خطوط المدينة', 'Medina Lines T-shirt',
   'Démo : dessin au trait.', 'تجريبي: رسم بالخطوط.', 'Demo: line drawing.', 'MEDINA', '#B5452B', 0.5, 0.42, 0.8, 5);

insert into public.creator_products (id, creator_id, product_key, slug, title_fr, title_ar, title_en, description_fr, description_ar, description_en)
select ('d0000000-0000-4000-8000-0000000002' || lpad(n::text, 2, '0'))::uuid, creator, key, slug, title_fr, title_ar, title_en, desc_fr, desc_ar, desc_en
from demo_products
on conflict (id) do nothing;

insert into public.creator_product_revisions (id, product_id, number, design, submitted_at)
select ('d0000000-0000-4000-8000-0000000003' || lpad(n::text, 2, '0'))::uuid,
       ('d0000000-0000-4000-8000-0000000002' || lpad(n::text, 2, '0'))::uuid, 1,
       jsonb_build_object('version', 1, 'product', key, 'layers', jsonb_build_array(jsonb_build_object(
         'id', 't1', 'kind', 'text', 'view', 'front', 'x', x, 'y', y, 'w', w, 'aspect', 0.3, 'rotation', 0,
         'text', text, 'font', 'jost', 'color', color))),
       now() - make_interval(days => days)
from demo_products
on conflict (id) do nothing;

-- Variants: every demo colour × size of the product (one colour each; sizes for garments).
insert into public.creator_product_variants (revision_id, color_option_id, size_option_id)
select ('d0000000-0000-4000-8000-0000000003' || lpad(d.n::text, 2, '0'))::uuid, c.id, s.id
from demo_products d
join public.studio_options c on c.product_key = d.key and c.kind = 'color' and c.id::text like 'd0000000-%'
left join public.studio_options s on s.product_key = d.key and s.kind = 'size' and s.id::text like 'd0000000-%'
on conflict do nothing;

update public.creator_products p
set status = 'published', published_revision_id = r.id, published_at = r.submitted_at
from public.creator_product_revisions r
where r.product_id = p.id and p.id::text like 'd0000000-%' and p.status = 'draft';

-- Main tracking link per demo creator, plus a few clicks.
insert into public.creator_links (creator_id, code) values
  ('d0000000-0000-4000-8000-0000000000c1', 'nourdemo'),
  ('d0000000-0000-4000-8000-0000000000c2', 'atlasdmo'),
  ('d0000000-0000-4000-8000-0000000000c3', 'medinadm')
on conflict do nothing;
insert into public.creator_link_clicks (link_id, creator_id, created_at)
select l.id, l.creator_id, now() - make_interval(hours => g)
from public.creator_links l cross join generate_series(1, 12) g
where l.code in ('nourdemo', 'atlasdmo')
  and not exists (select 1 from public.creator_link_clicks k where k.link_id = l.id);

commit;
select c.slug, count(p.*) filter (where p.status = 'published') as published
from public.creators c left join public.creator_products p on p.creator_id = c.id
group by c.slug order by c.slug;
