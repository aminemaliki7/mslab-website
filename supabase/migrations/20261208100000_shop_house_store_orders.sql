-- MSLAB Creators — house store "MSLAB Originals", retail prices and cash-on-delivery shop orders.
--
-- Owner request 2026-12-05: sell the house designs (the owner's illustrative photo set, AI-generated
-- and owned by MSLAB) as T-shirts, hoodies, a mug and a tote bag, under MSLAB's own name — never as
-- a real creator's work — with a real checkout, cash on delivery. Prices and the delivery fee were
-- proposed by Claude at the owner's request ("give each one a price") and can be changed later
-- (marketplace_prices rows; private.app_config 'shop_delivery_fee').
--
-- 1. creators: a house store has no auth user and no application.
-- 2. Colours and sizes for T-shirt and hoodie (Studio options, also offered to creators).
-- 3. Retail prices and the delivery fee.
-- 4. Shop orders go into the existing sales (business_sales): channel, delivery address,
--    attribution click; each line keeps the creator product variant it was made from.
-- 5. shop_cart_quote returns the delivery fee and total; submit_shop_order creates the order.
-- 6. The 10 house products, published.

-- ─── 1. House store ──────────────────────────────────────────────────────────
alter table public.creators add column is_house boolean not null default false;
alter table public.creators alter column application_id drop not null;
alter table public.creators
  add constraint creators_house_application check (is_house = (application_id is null));

-- Real creators keep their auth link (same delete cascade); the house store has none.
alter table public.creators
  add column user_id uuid generated always as (case when is_house then null else id end) stored;
alter table public.creators drop constraint creators_id_fkey;
alter table public.creators
  add constraint creators_user_id_fkey foreign key (user_id) references auth.users (id) on delete cascade;
create index creators_user_id_idx on public.creators (user_id);
create unique index creators_one_house on public.creators (is_house) where is_house;

-- ─── 2. Colours and sizes ────────────────────────────────────────────────────
insert into public.studio_options (product_key, kind, name_fr, name_ar, name_en, hex, sort_order) values
  ('tshirt', 'color', 'Blanc', 'أبيض', 'White', '#FFFFFF', 10),
  ('tshirt', 'color', 'Noir', 'أسود', 'Black', '#111111', 20),
  ('tshirt', 'color', 'Crème', 'كريمي', 'Cream', '#F2EBDD', 30),
  ('tshirt', 'color', 'Bleu ardoise', 'أزرق رمادي', 'Slate blue', '#5F7A92', 40),
  ('hoodie', 'color', 'Crème', 'كريمي', 'Cream', '#F2EBDD', 10),
  ('hoodie', 'color', 'Vert sauge', 'أخضر مريمي', 'Sage green', '#8C9A84', 20);

insert into public.studio_options (product_key, kind, name_fr, name_ar, name_en, sort_order)
select p.key, 'size', s.name, s.name, s.name, s.sort_order
from (values ('tshirt'), ('hoodie')) as p(key)
cross join (values ('S', 10), ('M', 20), ('L', 30), ('XL', 40), ('XXL', 50)) as s(name, sort_order);

-- ─── 3. Prices (MAD, TTC) and delivery fee ───────────────────────────────────
insert into public.marketplace_prices (product_key, price) values
  ('tshirt', 149),
  ('hoodie', 299),
  ('mug', 79),
  ('tote', 99);

insert into private.app_config (key, value) values ('shop_delivery_fee', '35')
on conflict (key) do update set value = excluded.value;

-- Flat delivery fee for a shop order (null when not set: the cart then says "confirmed by phone").
create or replace function private.shop_delivery_fee()
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case when value ~ '^[0-9]{1,5}(\.[0-9]{1,2})?$' then value::numeric end
  from private.app_config where key = 'shop_delivery_fee';
$$;
revoke execute on function private.shop_delivery_fee() from public, anon, authenticated;

-- ─── 4. Shop orders in the existing sales ────────────────────────────────────
alter table public.business_sales
  add column channel text not null default 'staff' check (channel in ('staff', 'shop')),
  add column delivery_city text check (char_length(delivery_city) <= 80),
  add column delivery_address text check (char_length(delivery_address) <= 300),
  add column creator_click_id uuid references public.creator_link_clicks (id) on delete set null;
create index business_sales_channel_idx on public.business_sales (channel, sold_at desc) where channel <> 'staff';
create index business_sales_creator_click_idx on public.business_sales (creator_click_id);

drop trigger business_sales_protect on public.business_sales;
create trigger business_sales_protect before update on public.business_sales
  for each row execute function private.business_protect_columns(
    'number', 'sold_at', 'order_status', 'payment_status', 'subtotal', 'discount_amount', 'total',
    'amount_paid', 'client_key', 'status_changed_at', 'cancelled_at', 'cancel_reason', 'created_by', 'created_at',
    'channel', 'creator_click_id'
  );

-- What production makes: the creator product variant (design revision, colour, size) of the line.
alter table public.business_sale_items
  add column creator_variant_id uuid references public.creator_product_variants (id) on delete restrict;
create index business_sale_items_creator_variant_idx on public.business_sale_items (creator_variant_id);

-- Per-IP-hash order limit (no raw IP stored).
create table private.shop_order_attempts (
  id bigint generated always as identity primary key,
  ip_hash text not null check (ip_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now()
);
create index shop_order_attempts_ip_idx on private.shop_order_attempts (ip_hash, created_at);
alter table private.shop_order_attempts enable row level security;

-- ─── 5. Cart quote (with delivery) and order intake ──────────────────────────
create or replace function public.shop_cart_quote(p_items jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_lines jsonb := '[]'::jsonb;
  v_subtotal numeric := 0;
  v_item jsonb;
  v_id uuid;
  v_qty integer;
  v_line jsonb;
  v_price numeric;
  v_shipping numeric;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 30 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    begin
      v_id := (v_item->>'variantId')::uuid;
      v_qty := (v_item->>'quantity')::integer;
    exception when others then
      raise exception 'invalid_payload' using errcode = '22023';
    end;
    if v_qty is null or v_qty < 1 or v_qty > 50 then
      raise exception 'invalid_payload' using errcode = '22023';
    end if;

    select private.shop_product_card(p.id) || jsonb_build_object(
             'variantId', v.id,
             'quantity', v_qty,
             'color', case when co.id is null then null else jsonb_build_object('name', jsonb_build_object('fr', co.name_fr, 'ar', co.name_ar, 'en', co.name_en), 'hex', co.hex) end,
             'size', case when so.id is null then null else jsonb_build_object('name', jsonb_build_object('fr', so.name_fr, 'ar', so.name_ar, 'en', so.name_en)) end),
           private.marketplace_price(p.product_key, v.size_option_id)
      into v_line, v_price
    from public.creator_product_variants v
    join public.creator_products p on p.published_revision_id = v.revision_id and p.status = 'published'
    join public.creators c on c.id = p.creator_id and c.status = 'active' and c.slug is not null
    left join public.studio_options co on co.id = v.color_option_id
    left join public.studio_options so on so.id = v.size_option_id
    where v.id = v_id and v.is_active and (co.id is null or co.is_active) and (so.id is null or so.is_active);

    if v_line is null or v_price is null then
      v_lines := v_lines || jsonb_build_array(jsonb_build_object('variantId', v_id, 'quantity', v_qty, 'available', false));
    else
      v_lines := v_lines || jsonb_build_array(v_line || jsonb_build_object(
        'available', true, 'unitPrice', v_price, 'lineTotal', v_price * v_qty));
      v_subtotal := v_subtotal + v_price * v_qty;
    end if;
    v_line := null;
    v_price := null;
  end loop;
  v_shipping := case when v_subtotal > 0 then private.shop_delivery_fee() end;
  return jsonb_build_object(
    'lines', v_lines,
    'subtotal', v_subtotal,
    'shipping', v_shipping,
    'total', v_subtotal + coalesce(v_shipping, 0));
end;
$$;

-- Public order intake (guest, cash on delivery). Idempotent on the client key; prices always
-- from marketplace_prices; one customer per phone number; staff are notified by the existing
-- business_sales insert trigger ("order.new"). Returns { number }.
create or replace function public.submit_shop_order(payload jsonb, submission_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key uuid;
  v_existing text;
  v_ip text := nullif(payload ->> 'ipHash', '');
  v_name text := btrim(coalesce(payload ->> 'fullName', ''));
  v_phone text := btrim(coalesce(payload ->> 'phone', ''));
  v_email text := lower(nullif(btrim(coalesce(payload ->> 'email', '')), ''));
  v_city text := btrim(coalesce(payload ->> 'city', ''));
  v_address text := btrim(coalesce(payload ->> 'address', ''));
  v_notes text := nullif(btrim(coalesce(payload ->> 'notes', '')), '');
  v_items jsonb := payload -> 'items';
  v_click uuid;
  v_days integer;
  v_customer uuid;
  v_sale uuid;
  v_number text;
  v_item jsonb;
  v_pos integer := 0;
  v_variant uuid;
  v_qty integer;
  v_price numeric(14, 2);
  v_description text;
  v_subtotal numeric(14, 2) := 0;
  v_fee numeric(14, 2);
begin
  perform private.check_submission_key(submission_key);
  begin
    v_key := (payload ->> 'clientKey')::uuid;
  exception when others then
    raise exception 'invalid_payload' using errcode = '22023';
  end;
  if v_key is null then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;
  select s.number into v_existing from public.business_sales s where s.client_key = v_key and s.channel = 'shop';
  if v_existing is not null then
    return jsonb_build_object('number', v_existing);
  end if;

  if char_length(v_name) not between 2 and 120
     or v_phone !~ '^\+[1-9][0-9]{6,14}$'
     or char_length(v_city) not between 2 and 80
     or char_length(v_address) not between 5 and 300
     or char_length(coalesce(v_notes, '')) > 1000
     or (v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'))
     or (v_ip is not null and v_ip !~ '^[a-f0-9]{64}$')
     or jsonb_typeof(v_items) is distinct from 'array'
     or jsonb_array_length(v_items) not between 1 and 30 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;

  if v_ip is not null then
    if (select count(*) from private.shop_order_attempts a
        where a.ip_hash = v_ip and a.created_at > now() - interval '1 hour') >= 5 then
      raise exception 'rate_limited' using errcode = 'P0001';
    end if;
    insert into private.shop_order_attempts (ip_hash) values (v_ip);
    delete from private.shop_order_attempts where created_at < now() - interval '1 day';
  end if;

  -- Attribution: a tracking-link click still inside the window (last link wins, §3.2).
  begin
    v_click := nullif(payload ->> 'clickId', '')::uuid;
  exception when others then
    v_click := null;
  end;
  if v_click is not null then
    select coalesce(nullif(c.value, '')::integer, 30) into v_days from private.app_config c where c.key = 'creator_attribution_days';
    if not exists (
      select 1 from public.creator_link_clicks k
      where k.id = v_click and k.created_at > now() - make_interval(days => coalesce(v_days, 30))
    ) then
      v_click := null;
    end if;
  end if;

  select c.id into v_customer from public.business_customers c
  where c.phone = v_phone and not c.is_archived
  order by c.created_at
  limit 1;
  if v_customer is null then
    insert into public.business_customers (customer_type, name, phone, email, address, city, notes, created_by)
    values ('individual', v_name, v_phone, v_email, v_address, v_city, 'Client de la boutique en ligne.', null)
    returning id into v_customer;
  end if;

  v_number := private.next_document_number('sale');
  insert into public.business_sales (
    number, customer_id, notes, client_key, channel, delivery_city, delivery_address, creator_click_id, created_by
  ) values (
    v_number, v_customer, v_notes, v_key, 'shop', v_city, v_address, v_click, null
  ) returning id into v_sale;

  for v_item in select value from jsonb_array_elements(v_items) loop
    v_pos := v_pos + 1;
    begin
      v_variant := (v_item ->> 'variantId')::uuid;
      v_qty := (v_item ->> 'quantity')::integer;
    exception when others then
      raise exception 'invalid_payload' using errcode = '22023';
    end;
    if v_variant is null or v_qty is null or v_qty not between 1 and 50 then
      raise exception 'invalid_payload' using errcode = '22023';
    end if;

    select private.marketplace_price(p.product_key, v.size_option_id),
           left(concat_ws(' · ', p.title_fr, co.name_fr, so.name_fr) || ' — ' || c.display_name, 300)
      into v_price, v_description
    from public.creator_product_variants v
    join public.creator_products p on p.published_revision_id = v.revision_id and p.status = 'published'
    join public.creators c on c.id = p.creator_id and c.status = 'active' and c.slug is not null
    left join public.studio_options co on co.id = v.color_option_id
    left join public.studio_options so on so.id = v.size_option_id
    where v.id = v_variant and v.is_active and (co.id is null or co.is_active) and (so.id is null or so.is_active);
    if v_price is null then
      raise exception 'cart_unavailable' using errcode = 'P0001';
    end if;

    insert into public.business_sale_items (
      sale_id, position, line_kind, description, quantity, unit_price, line_total, creator_variant_id
    ) values (
      v_sale, v_pos, 'custom', v_description, v_qty, v_price, v_price * v_qty, v_variant
    );
    v_subtotal := v_subtotal + v_price * v_qty;
    v_price := null;
    v_description := null;
  end loop;

  v_fee := private.shop_delivery_fee();
  if v_fee is not null and v_fee > 0 then
    v_pos := v_pos + 1;
    insert into public.business_sale_items (sale_id, position, line_kind, description, quantity, unit_price, line_total)
    values (v_sale, v_pos, 'service', 'Livraison', 1, v_fee, v_fee);
    v_subtotal := v_subtotal + v_fee;
  end if;

  perform private.business_set_rpc(true);
  update public.business_sales set subtotal = v_subtotal, total = v_subtotal where id = v_sale;
  perform private.business_set_rpc(false);

  insert into public.business_sale_events (sale_id, event_type, to_status, amount, note, created_by)
  values (v_sale, 'created', 'new', v_subtotal, 'Commande boutique en ligne (paiement à la livraison).', null);

  return jsonb_build_object('number', v_number);
end;
$$;
revoke all on function public.submit_shop_order(jsonb, text) from public;
grant execute on function public.submit_shop_order(jsonb, text) to anon, authenticated;

-- ─── 6. The house store and its 10 products ──────────────────────────────────
-- Photos: public/shop/mslab-originals/*.webp (site files, owner-supplied set, 1000 px wide).
-- Print files: none yet — production needs print-ready artwork for each design (artwork_paths).
do $$
declare
  v_creator uuid;
  v_product uuid;
  v_revision uuid;
  r record;
begin
  insert into public.creators (id, is_house, display_name, slug, bio)
  values (gen_random_uuid(), true, 'MSLAB Originals', 'mslab-originals',
          'Les créations originales de MSLAB, fabriquées à la commande.')
  returning id into v_creator;

  for r in
    select * from (values
      (1, 'tshirt', 't-shirt-soleil-sur-la-mer', 'Crème', 1247,
       'T-shirt Soleil sur la mer', 'تيشيرت شمس فوق البحر', 'Sun Over the Sea T-shirt',
       'T-shirt crème, imprimé d''un soleil orange au-dessus de vagues bleues.',
       'تيشيرت بلون كريمي، مطبوع بشمس برتقالية فوق أمواج زرقاء.',
       'Cream T-shirt printed with an orange sun above blue waves.'),
      (2, 'tshirt', 't-shirt-astronaute', 'Noir', 1249,
       'T-shirt Astronaute', 'تيشيرت رائد الفضاء', 'Astronaut T-shirt',
       'T-shirt noir, imprimé d''un astronaute dessiné au trait blanc parmi les étoiles.',
       'تيشيرت أسود، مطبوع برائد فضاء مرسوم بخط أبيض بين النجوم.',
       'Black T-shirt printed with a white line-drawn astronaut among the stars.'),
      (3, 'tshirt', 't-shirt-palmiers', 'Blanc', 1247,
       'T-shirt Palmiers', 'تيشيرت النخيل', 'Palm Trees T-shirt',
       'T-shirt blanc, imprimé d''une photo de palmiers en noir et blanc.',
       'تيشيرت أبيض، مطبوع بصورة نخيل بالأبيض والأسود.',
       'White T-shirt printed with a black-and-white photo of palm trees.'),
      (4, 'tshirt', 't-shirt-fleurs-roses', 'Blanc', 1252,
       'T-shirt Fleurs roses', 'تيشيرت الزهور الوردية', 'Pink Flowers T-shirt',
       'T-shirt blanc, imprimé d''un bouquet de fleurs roses.',
       'تيشيرت أبيض، مطبوع بباقة زهور وردية.',
       'White T-shirt printed with a spray of pink flowers.'),
      (5, 'tshirt', 't-shirt-visage-au-trait', 'Noir', 1252,
       'T-shirt Visage au trait', 'تيشيرت وجه بالخط', 'Line Portrait T-shirt',
       'T-shirt noir, imprimé d''un visage dessiné d''un trait blanc, avec une touche orange.',
       'تيشيرت أسود، مطبوع بوجه مرسوم بخط أبيض مع لمسة برتقالية.',
       'Black T-shirt printed with a white line-drawn face and a touch of orange.'),
      (6, 'tshirt', 't-shirt-la-grande-vague', 'Bleu ardoise', 1250,
       'T-shirt La grande vague', 'تيشيرت الموجة الكبيرة', 'Great Wave T-shirt',
       'T-shirt bleu ardoise, imprimé d''une grande vague dans le style des estampes japonaises.',
       'تيشيرت أزرق رمادي، مطبوع بموجة كبيرة على طراز النقوش اليابانية.',
       'Slate-blue T-shirt printed with a great wave in the style of Japanese woodblock prints.'),
      (7, 'hoodie', 'hoodie-montagne', 'Vert sauge', 1250,
       'Hoodie Montagne', 'هودي الجبل', 'Mountain Hoodie',
       'Hoodie vert sauge, petit motif de montagne blanc sur la poitrine.',
       'هودي بلون أخضر مريمي، رسمة جبل صغيرة بيضاء على الصدر.',
       'Sage-green hoodie with a small white mountain on the chest.'),
      (8, 'hoodie', 'hoodie-petit-soleil', 'Crème', 1252,
       'Hoodie Petit soleil', 'هودي الشمس الصغيرة', 'Little Sun Hoodie',
       'Hoodie crème, petit soleil orange sur la poitrine.',
       'هودي بلون كريمي، شمس برتقالية صغيرة على الصدر.',
       'Cream hoodie with a small orange sun on the chest.'),
      (9, 'mug', 'mug-la-grande-vague', null, 1283,
       'Mug La grande vague', 'كوب الموجة الكبيرة', 'Great Wave Mug',
       'Mug blanc, imprimé d''une grande vague dans le style des estampes japonaises.',
       'كوب أبيض، مطبوع بموجة كبيرة على طراز النقوش اليابانية.',
       'White mug printed with a great wave in the style of Japanese woodblock prints.'),
      (10, 'tote', 'tote-bag-montagnes-au-soleil', null, 1122,
       'Tote bag Montagnes au soleil', 'حقيبة قماش جبال وشمس', 'Mountains and Sun Tote Bag',
       'Tote bag imprimé de montagnes colorées sous un soleil orange.',
       'حقيبة قماش مطبوعة بجبال ملونة تحت شمس برتقالية.',
       'Tote bag printed with colourful mountains under an orange sun.')
    ) as t(ord, product_key, slug, color_fr, height, title_fr, title_ar, title_en, description_fr, description_ar, description_en)
  loop
    insert into public.creator_products (
      creator_id, product_key, slug, title_fr, title_ar, title_en, description_fr, description_ar, description_en
    ) values (
      v_creator, r.product_key, r.slug, r.title_fr, r.title_ar, r.title_en,
      r.description_fr || ' Création originale MSLAB, fabriquée à la commande.',
      r.description_ar || ' تصميم أصلي من MSLAB، يُصنع حسب الطلب.',
      r.description_en || ' An original MSLAB design, made to order.'
    ) returning id into v_product;

    insert into public.creator_product_revisions (product_id, number, design, mockups, submitted_at)
    values (
      v_product, 1,
      jsonb_build_object('version', 1, 'source', 'house'),
      jsonb_build_array(jsonb_build_object(
        'view', 'front', 'path', '/shop/mslab-originals/' || r.slug || '.webp', 'width', 1000, 'height', r.height)),
      now()
    ) returning id into v_revision;

    -- The colour shown on the photo × every size of the product (mug, tote: one variant).
    insert into public.creator_product_variants (revision_id, color_option_id, size_option_id)
    select v_revision, c.id, s.id
    from (
      select o.id from public.studio_options o
      where r.color_fr is not null and o.product_key = r.product_key and o.kind = 'color' and o.name_fr = r.color_fr
      union all select null::uuid where r.color_fr is null
    ) c
    cross join (
      select o.id from public.studio_options o where o.product_key = r.product_key and o.kind = 'size'
      union all select null::uuid
      where not exists (select 1 from public.studio_options o where o.product_key = r.product_key and o.kind = 'size')
    ) s;

    if not exists (select 1 from public.creator_product_variants where revision_id = v_revision) then
      raise exception 'house product % has no variant', r.slug;
    end if;

    -- Newest first in the shop: product 1 is shown first.
    update public.creator_products
    set status = 'published', published_revision_id = v_revision, published_at = now() - make_interval(mins => r.ord)
    where id = v_product;
  end loop;
end;
$$;
