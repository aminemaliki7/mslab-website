-- ═══════════════════════════════════════════════════════════════════════════════
-- MSLAB — DEMO workflow (mslab-dev ONLY — never run on production)
--
-- Plays one realistic story through the SAME business functions the admin uses, so every
-- effect is real: stock ledger, payments, closing report, notifications, public tracking.
-- Everything it creates is marked "[DEMO]" and is removed by supabase/demo/demo_cleanup.sql.
-- Walkthrough of what to open and what to expect: docs/DEMO_WORKFLOW.md.
--
-- Story (Morocco dates, "today" = the day you run it):
--   D-2  A company asks for 200 embroidered T-shirts on the website → the Gérant creates the
--        customer from the request, buys 300 blank T-shirts, records the sale with a 5 000 MAD
--        deposit, assigns it, starts production, logs the day, pays the electricity bill and
--        CLOSES the day (frozen report).
--   D-1  Embroidery done → quality control finds 3 pieces to redo (comment) → order ready;
--        a follow-up task "call the customer for delivery" is created for today.
--   D    A walk-in customer buys 15 notebooks in cash (stock falls under its threshold);
--        a school orders 500 flyers (to confirm); the first customer writes a message.
--
-- Acts as an existing ADMINISTRATOR (with MFA claims) so permissions and RLS apply exactly as
-- in the app. Choose the account with:  select set_config('demo.actor', '<email>', false);
-- before running; default = the earliest administrator.
-- ═══════════════════════════════════════════════════════════════════════════════

do $demo$
declare
  v_actor uuid;
  v_today date := (now() at time zone 'Africa/Casablanca')::date;
  v_d1 date := v_today - 2;
  v_d2 date := v_today - 1;
  v_at timestamptz;
  v_request uuid;
  v_cat_textile uuid;
  v_cat_paper uuid;
  v_cat_energy uuid;
  v_supplier uuid;
  v_tshirt uuid;
  v_notebook uuid;
  v_atlas uuid;
  v_school uuid;
  v_sale_atlas uuid;
  v_sale_counter uuid;
  v_sale_school uuid;
begin
  if exists (select 1 from public.business_customers where name like '[DEMO]%') then
    raise exception 'DEMO data already present — run supabase/demo/demo_cleanup.sql first.';
  end if;
  if exists (select 1 from public.business_daily_reports where report_date = v_today - 2) then
    raise exception 'Day % is already closed: the demo needs it open.', v_today - 2;
  end if;

  select p.id into v_actor
  from public.admin_profiles p
  join public.staff_roles sr on sr.staff_id = p.id
  join public.roles r on r.id = sr.role_id and r.key = 'administrator'
  where p.is_active
    and (nullif(current_setting('demo.actor', true), '') is null or lower(p.email) = lower(current_setting('demo.actor', true)))
  order by p.created_at
  limit 1;
  if v_actor is null then
    raise exception 'No active administrator found for the demo.';
  end if;

  -- ── D-2 · 09:12 — the website request arrives (public form, as the visitor) ─────────
  insert into public.quotation_requests (submission_id, kind, full_name, company_name, email, phone, message, consent, created_at, source_path)
  values (gen_random_uuid(), 'custom', '[DEMO] Youssef Alami', '[DEMO] Atlas Events', 'contact@atlas-events.example', '+212600000101',
          '[DEMO] Bonjour, nous organisons un séminaire le mois prochain et cherchons 200 T-shirts blancs brodés avec notre logo.',
          true, (v_d1 + time '09:12') at time zone 'Africa/Casablanca', '/fr/sur-mesure')
  returning id into v_request;
  insert into public.custom_request_details (quotation_request_id, project_type, description, quantity)
  values (v_request, 'T-shirts brodés', '[DEMO] 200 T-shirts blancs 180 g, logo brodé côté cœur, tailles S à XL.', 200);

  -- From here on: the signed-in staff member (MFA), through RLS and the business RPCs.
  perform set_config('request.jwt.claims', json_build_object('sub', v_actor, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  perform set_config('role', 'authenticated', true);

  -- Reference lists (entered by the shop; demo values).
  insert into public.business_categories (kind, name) values ('product', '[DEMO] Textile') returning id into v_cat_textile;
  insert into public.business_categories (kind, name) values ('product', '[DEMO] Papeterie') returning id into v_cat_paper;
  insert into public.business_categories (kind, name) values ('expense', '[DEMO] Énergie') returning id into v_cat_energy;
  insert into public.business_suppliers (name, phone) values ('[DEMO] Textiles du Souss', '+212600000201') returning id into v_supplier;

  -- Stock items. The notebooks start with 30 in stock (posted as an "initial" movement).
  insert into public.business_products (name, sku, item_type, category_id, unit, purchase_cost, selling_price, track_stock, quantity_on_hand, min_stock)
  values ('[DEMO] T-shirt blanc coton 180 g', 'DEMO-0001', 'product', v_cat_textile, 'pièce', 25, 60, true, 0, 50)
  returning id into v_tshirt;
  insert into public.business_products (name, sku, item_type, category_id, unit, purchase_cost, selling_price, track_stock, quantity_on_hand, min_stock)
  values ('[DEMO] Cahier 96 pages', 'DEMO-0002', 'product', v_cat_paper, 'pièce', 4.5, 8, true, 30, 20)
  returning id into v_notebook;

  -- ── D-2 · 10:00 — customer created from the request, request linked ─────────────────
  insert into public.business_customers (customer_type, name, contact_name, phone, email, city, created_at)
  values ('company', '[DEMO] Atlas Events', 'Youssef Alami', '+212600000101', 'contact@atlas-events.example', 'Casablanca',
          (v_d1 + time '10:00') at time zone 'Africa/Casablanca')
  returning id into v_atlas;
  perform public.business_link_customer(v_atlas, v_request);

  -- ── D-2 · 10:30 — 300 blank T-shirts bought (stock purchase: +300, cost 25) ──────────
  perform public.business_record_expense(jsonb_build_object(
    'client_key', gen_random_uuid(), 'label', '[DEMO] Achat 300 T-shirts blancs', 'amount', 7500,
    'treatment', 'stock_purchase', 'expense_date', v_d1, 'supplier_id', v_supplier, 'payment_method', 'transfer',
    'reference', 'FAC-DEMO-118',
    'items', jsonb_build_array(jsonb_build_object('product_id', v_tshirt, 'quantity', 300, 'unit_cost', 25))));

  -- ── D-2 · 11:30 — the sale: 200 T-shirts + embroidery, 5 000 MAD deposit ─────────────
  -- Stock 300 → 100. The website request follows the order (migration B): → "accepted".
  v_sale_atlas := public.business_record_sale(jsonb_build_object(
    'client_key', gen_random_uuid(), 'customer_id', v_atlas, 'quotation_request_id', v_request,
    'sold_at', (v_d1 + time '11:30') at time zone 'Africa/Casablanca', 'order_status', 'new',
    'notes', '[DEMO] Séminaire Atlas Events — livraison au client.',
    'items', jsonb_build_array(
      jsonb_build_object('line_kind', 'product', 'product_id', v_tshirt, 'quantity', 200, 'unit_price', 60),
      jsonb_build_object('line_kind', 'custom', 'description', 'Broderie logo côté cœur (1 couleur)', 'quantity', 200, 'unit_price', 8)),
    'payment', jsonb_build_object('amount', 5000, 'method', 'transfer', 'reference', 'VIR-DEMO-001')));

  -- Production planning: who, promised date, what to produce.
  update public.business_sales
  set assigned_to = v_actor, delivery_due = v_today + 3,
      production_notes = '[DEMO] 200 pièces : 40 S · 60 M · 60 L · 40 XL. Logo 8 cm côté cœur, fil bleu marine. Plier et emballer par 10.'
  where id = v_sale_atlas;
  perform public.business_set_sale_status(v_sale_atlas, 'confirmed', '[DEMO] BAT du logo validé par le client.');
  perform public.business_set_sale_status(v_sale_atlas, 'in_production', null);

  -- Daily journal + an operating expense of the day.
  insert into public.business_activities (activity_type, title, description, occurred_at, responsible_id, customer_id, sale_id)
  values ('new_order', '[DEMO] Commande Atlas Events lancée', '200 T-shirts brodés, acompte de 5 000 MAD reçu.',
          (v_d1 + time '11:45') at time zone 'Africa/Casablanca', v_actor, v_atlas, v_sale_atlas),
         ('purchase', '[DEMO] 300 T-shirts reçus du fournisseur', 'Livraison complète, contrôlée.',
          (v_d1 + time '15:00') at time zone 'Africa/Casablanca', v_actor, null, null);
  perform public.business_record_expense(jsonb_build_object(
    'client_key', gen_random_uuid(), 'label', '[DEMO] Facture électricité atelier', 'amount', 450,
    'treatment', 'operating', 'expense_date', v_d1, 'category_id', v_cat_energy, 'payment_method', 'cash'));

  -- ── D-2 · 19:00 — day closed: the report is frozen, the day is locked ────────────────
  perform public.business_close_day(v_d1,
    '[DEMO] Grosse commande Atlas Events lancée, stock T-shirts réapprovisionné.',
    null,
    'Broderie en deux jours, contrôle qualité avant livraison.',
    'Contrôle qualité demain, appeler le client pour la livraison.');

  -- ── D-1 — production finished, quality control, order ready ─────────────────────────
  insert into public.business_activities (activity_type, title, description, occurred_at, responsible_id, customer_id, sale_id)
  values ('production_completed', '[DEMO] Broderie terminée : 200 pièces', null,
          (v_d2 + time '16:00') at time zone 'Africa/Casablanca', v_actor, v_atlas, v_sale_atlas);
  perform public.business_set_sale_status(v_sale_atlas, 'quality_check', null);
  perform public.business_add_sale_comment(v_sale_atlas, '[DEMO] Contrôle qualité : 3 pièces à reprendre (fil décalé).');
  perform public.business_add_sale_comment(v_sale_atlas, '[DEMO] 3 pièces reprises, commande complète et emballée.');
  perform public.business_set_sale_status(v_sale_atlas, 'ready', null);
  insert into public.business_tasks (title, description, assigned_to, priority, due_date, customer_id, sale_id)
  values ('[DEMO] Appeler Atlas Events pour fixer la livraison', 'Confirmer l''adresse et l''heure ; rappeler le solde de 8 600 MAD.',
          v_actor, 'high', v_today, v_atlas, v_sale_atlas);

  -- ── D (today) — counter sale, new order to confirm, message from the customer ───────
  -- 15 notebooks paid cash: stock 30 → 15, under the threshold of 20 (low-stock alert).
  v_sale_counter := public.business_record_sale(jsonb_build_object(
    'client_key', gen_random_uuid(), 'order_status', 'delivered',
    'notes', '[DEMO] Vente comptoir.',
    'items', jsonb_build_array(jsonb_build_object('line_kind', 'product', 'product_id', v_notebook, 'quantity', 15, 'unit_price', 8)),
    'payment', jsonb_build_object('amount', 120, 'method', 'cash')));

  insert into public.business_customers (customer_type, name, contact_name, phone, city)
  values ('company', '[DEMO] École Al Amal', 'Mme Benali', '+212600000301', 'Rabat')
  returning id into v_school;
  v_sale_school := public.business_record_sale(jsonb_build_object(
    'client_key', gen_random_uuid(), 'customer_id', v_school, 'order_status', 'new',
    'notes', '[DEMO] Flyers portes ouvertes — à confirmer après BAT.',
    'items', jsonb_build_array(jsonb_build_object('line_kind', 'custom', 'description', 'Impression flyers A5 recto-verso', 'quantity', 500, 'unit_price', 0.6))));
  update public.business_sales set delivery_due = v_today + 5 where id = v_sale_school;

  perform set_config('role', 'postgres', true);
  -- A contact message from the first customer (public form): the admin suggests linking it.
  insert into public.inquiries (submission_id, full_name, email, phone, subject, message, consent, locale, source_path)
  values (gen_random_uuid(), '[DEMO] Youssef Alami', 'contact@atlas-events.example', '+212600000101',
          '[DEMO] Badges pour le séminaire',
          '[DEMO] Pouvez-vous aussi imprimer 200 badges nominatifs pour le même événement ?', true, 'fr', '/fr/contact');

  raise notice 'DEMO loaded: request %, sales % / % / %', v_request, v_sale_atlas, v_sale_counter, v_sale_school;
end;
$demo$;
