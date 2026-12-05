-- MSLAB Creators — shop foundation (docs/CREATOR_SHOP_PROPOSAL.md §2.3, §3, §4.4).
--
-- What this adds:
--  * creator products, their immutable revisions (the design that was reviewed) and the
--    colour × size variants a published revision is sold in;
--  * MSLAB's retail prices per Studio product (optionally per size), with effective dates;
--  * creator tracking links and their clicks (hashed IP only) for attribution;
--  * read-only RPCs for the public shop pages and the cart, and the creator's shop overview.
--
-- Not in this file: the creator-side editor and moderation RPCs (Phase 2), order intake and
-- commissions (Phase 4). Rows are created by those later; for now only a LOCAL stack is seeded
-- with demo data (never the live project).
--
-- Additive only: no existing table, function or row is changed except one nullable column on
-- public.creators. Every new table has RLS; visitors read only through the RPCs below.
-- Apply to the live project only with the owner's separate, explicit approval.

-- ─── 1. Types ────────────────────────────────────────────────────────────────
create type public.creator_product_status as enum (
  'draft', 'submitted', 'under_review', 'changes_requested', 'approved', 'published', 'paused', 'removed'
);

-- ─── 2. Creator profile image (public bucket "catalog", folder creators/) ────
alter table public.creators
  add column avatar_path text check (avatar_path is null or (char_length(avatar_path) <= 300 and avatar_path ~ '^creators/'));

-- ─── 3. Creator products ─────────────────────────────────────────────────────
create table public.creator_products (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creators (id) on delete cascade,
  -- The MSLAB product the design is printed on (Studio configuration: views, colours, sizes).
  product_key text not null references public.studio_products (key) on delete restrict,
  slug text not null check (char_length(slug) between 2 and 60 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title_fr text not null check (char_length(btrim(title_fr)) between 2 and 120),
  title_ar text check (char_length(btrim(title_ar)) between 2 and 120),
  title_en text check (char_length(btrim(title_en)) between 2 and 120),
  description_fr text check (char_length(description_fr) <= 2000),
  description_ar text check (char_length(description_ar) <= 2000),
  description_en text check (char_length(description_en) <= 2000),
  status public.creator_product_status not null default 'draft',
  -- The revision customers see; kept while paused so the product can be resumed.
  published_revision_id uuid,
  published_at timestamptz,
  status_reason text check (char_length(status_reason) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (creator_id, slug),
  unique (id, creator_id),
  constraint creator_products_published check (status <> 'published' or (published_revision_id is not null and published_at is not null))
);
create index creator_products_published_idx on public.creator_products (published_at desc) where status = 'published';
create trigger creator_products_set_updated_at before update on public.creator_products
  for each row execute function public.set_updated_at();

-- A revision is the exact design that was submitted. Once submitted it never changes: edits
-- create a new revision, and orders point to the revision that was sold.
create table public.creator_product_revisions (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.creator_products (id) on delete cascade,
  number integer not null check (number >= 1),
  -- Studio design spec (features/print-on-demand/design.ts, StoredDesign).
  design jsonb not null check (jsonb_typeof(design) = 'object' and octet_length(design::text) <= 60000),
  -- Original files in the private bucket creator-files (Phase 2): production only, never public.
  artwork_paths text[] not null default '{}' check (cardinality(artwork_paths) <= 10),
  -- Approved mockups copied to the public catalog bucket: [{ "view", "path", "width", "height" }].
  mockups jsonb not null default '[]' check (jsonb_typeof(mockups) = 'array' and jsonb_array_length(mockups) <= 10),
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (product_id, number),
  unique (id, product_id)
);

alter table public.creator_products
  add constraint creator_products_published_revision_fk
  foreign key (published_revision_id, id) references public.creator_product_revisions (id, product_id);

create or replace function private.creator_revision_frozen()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.submitted_at is not null
     and (new.design is distinct from old.design
          or new.artwork_paths is distinct from old.artwork_paths
          or new.submitted_at is distinct from old.submitted_at
          or new.product_id is distinct from old.product_id
          or new.number is distinct from old.number) then
    raise exception 'revision_frozen' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function private.creator_revision_frozen() from public, anon, authenticated;
create trigger creator_product_revisions_frozen before update on public.creator_product_revisions
  for each row execute function private.creator_revision_frozen();

-- Colour × size combinations of a revision (MSLAB's Studio options for that product).
create table public.creator_product_variants (
  id uuid primary key default gen_random_uuid(),
  revision_id uuid not null references public.creator_product_revisions (id) on delete cascade,
  color_option_id uuid references public.studio_options (id) on delete restrict,
  size_option_id uuid references public.studio_options (id) on delete restrict,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique nulls not distinct (revision_id, color_option_id, size_option_id)
);

-- A variant only uses options of its own product and of the right kind.
create or replace function private.creator_variant_options_valid()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_key text;
begin
  select p.product_key into v_key
  from public.creator_product_revisions r join public.creator_products p on p.id = r.product_id
  where r.id = new.revision_id;
  if new.color_option_id is not null and not exists (
    select 1 from public.studio_options o where o.id = new.color_option_id and o.kind = 'color' and o.product_key = v_key
  ) then
    raise exception 'invalid_color' using errcode = '23514';
  end if;
  if new.size_option_id is not null and not exists (
    select 1 from public.studio_options o where o.id = new.size_option_id and o.kind = 'size' and o.product_key = v_key
  ) then
    raise exception 'invalid_size' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function private.creator_variant_options_valid() from public, anon, authenticated;
create trigger creator_product_variants_options before insert or update on public.creator_product_variants
  for each row execute function private.creator_variant_options_valid();

-- ─── 4. Retail prices (set by MSLAB; creators never change them) ─────────────
-- Never updated in place: a new price closes the open row (effective_to) and opens a new one.
create table public.marketplace_prices (
  id uuid primary key default gen_random_uuid(),
  product_key text not null references public.studio_products (key) on delete restrict,
  -- null = every size of the product; a size row overrides it.
  size_option_id uuid references public.studio_options (id) on delete restrict,
  price numeric(10, 2) not null check (price > 0 and price < 100000),
  effective_from timestamptz not null default now(),
  effective_to timestamptz,
  created_by uuid default auth.uid() references public.admin_profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint marketplace_prices_period check (effective_to is null or effective_to > effective_from)
);
create unique index marketplace_prices_one_open on public.marketplace_prices
  (product_key, coalesce(size_option_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where effective_to is null;

-- Current price of a product in a size: the size's own price, else the product's.
create or replace function private.marketplace_price(p_product_key text, p_size_option uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select m.price
  from public.marketplace_prices m
  where m.product_key = p_product_key
    and (m.size_option_id = p_size_option or m.size_option_id is null)
    and m.effective_from <= now()
    and (m.effective_to is null or m.effective_to > now())
  order by (m.size_option_id is null), m.effective_from desc
  limit 1;
$$;
revoke execute on function private.marketplace_price(text, uuid) from public, anon, authenticated;

-- ─── 5. Tracking links and clicks ────────────────────────────────────────────
create table public.creator_links (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creators (id) on delete cascade,
  -- null = the creator's main link (to their page); otherwise a link to one of their products.
  product_id uuid,
  code text not null unique check (code ~ '^[a-z0-9]{8}$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (product_id, creator_id) references public.creator_products (id, creator_id) on delete cascade
);
create unique index creator_links_one_main on public.creator_links (creator_id) where product_id is null;

create table public.creator_link_clicks (
  -- Random id: the value of the visitor's attribution cookie (it names no creator).
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references public.creator_links (id) on delete cascade,
  creator_id uuid not null references public.creators (id) on delete cascade,
  product_id uuid references public.creator_products (id) on delete set null,
  ip_hash text check (ip_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now()
);
create index creator_link_clicks_creator on public.creator_link_clicks (creator_id, created_at);
create index creator_link_clicks_ip on public.creator_link_clicks (ip_hash, created_at);

create or replace function private.new_creator_link_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'abcdefghijkmnpqrstuvwxyz23456789';
  bytes bytea := extensions.gen_random_bytes(8);
  code text := '';
begin
  for i in 0..7 loop
    code := code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  return code;
end;
$$;
revoke execute on function private.new_creator_link_code() from public, anon, authenticated;

-- Attribution window in days (D8: stored for analytics and disputes; editable by MSLAB).
insert into private.app_config (key, value) values ('creator_attribution_days', '30')
on conflict (key) do nothing;

-- ─── 6. Permission ───────────────────────────────────────────────────────────
insert into public.permissions (key, module, sort_order) values
  ('creators.products.review', 'creators', 202)
on conflict (key) do nothing;

-- ─── 7. Public shop RPCs (read-only, published data only) ────────────────────
-- A creator is shown while active and with a store address; a product while published.

-- Public fields of a published product, as a card (no private file, no internal data).
create or replace function private.shop_product_card(p_product_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'slug', p.slug,
    'productKey', p.product_key,
    'title', jsonb_build_object('fr', p.title_fr, 'ar', p.title_ar, 'en', p.title_en),
    'creator', jsonb_build_object('slug', c.slug, 'name', c.display_name),
    'publishedAt', p.published_at,
    'mockups', r.mockups,
    -- Text layers only (what is printed anyway): lets a page draw a preview before mockups exist.
    'preview', coalesce((
      select jsonb_agg(jsonb_build_object(
        'view', l->>'view', 'text', l->>'text', 'color', l->>'color',
        'x', (l->>'x')::numeric, 'y', (l->>'y')::numeric, 'w', (l->>'w')::numeric))
      from jsonb_array_elements(case when jsonb_typeof(r.design->'layers') = 'array' then r.design->'layers' else '[]'::jsonb end) l
      where l->>'kind' = 'text'
    ), '[]'::jsonb),
    'priceFrom', (
      select min(private.marketplace_price(p.product_key, v.size_option_id))
      from public.creator_product_variants v where v.revision_id = r.id and v.is_active
    )
  )
  from public.creator_products p
  join public.creators c on c.id = p.creator_id
  join public.creator_product_revisions r on r.id = p.published_revision_id
  where p.id = p_product_id and p.status = 'published' and c.status = 'active' and c.slug is not null;
$$;
revoke execute on function private.shop_product_card(uuid) from public, anon, authenticated;

-- Creators with at least one published product (newest activity first).
create or replace function public.shop_creators()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x.card order by x.latest desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
             'slug', c.slug, 'name', c.display_name, 'bio', c.bio, 'avatarPath', c.avatar_path,
             'productCount', count(*)) as card,
           max(p.published_at) as latest
    from public.creators c
    join public.creator_products p on p.creator_id = c.id and p.status = 'published'
    where c.status = 'active' and c.slug is not null
    group by c.id
  ) x;
$$;
revoke execute on function public.shop_creators() from public;
grant execute on function public.shop_creators() to anon, authenticated;

-- Newest published products across creators (shop landing).
create or replace function public.shop_products(p_limit integer default 24)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(private.shop_product_card(x.id) order by x.published_at desc), '[]'::jsonb)
  from (
    select p.id, p.published_at
    from public.creator_products p
    join public.creators c on c.id = p.creator_id and c.status = 'active' and c.slug is not null
    where p.status = 'published'
    order by p.published_at desc
    limit least(greatest(coalesce(p_limit, 24), 1), 60)
  ) x;
$$;
revoke execute on function public.shop_products(integer) from public;
grant execute on function public.shop_products(integer) to anon, authenticated;

-- One creator's public page; null when unknown, without a store address, or not active.
create or replace function public.shop_creator(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'slug', c.slug, 'name', c.display_name, 'bio', c.bio, 'avatarPath', c.avatar_path,
    'socialLinks', c.social_links,
    'products', coalesce((
      select jsonb_agg(private.shop_product_card(p.id) order by p.published_at desc)
      from public.creator_products p where p.creator_id = c.id and p.status = 'published'
    ), '[]'::jsonb)
  )
  from public.creators c
  where c.slug = lower(p_slug) and c.status = 'active';
$$;
revoke execute on function public.shop_creator(text) from public;
grant execute on function public.shop_creator(text) to anon, authenticated;

-- One product page: card + descriptions + variants with their current price.
create or replace function public.shop_product(p_creator_slug text, p_product_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.shop_product_card(p.id) || jsonb_build_object(
    'description', jsonb_build_object('fr', p.description_fr, 'ar', p.description_ar, 'en', p.description_en),
    'creator', jsonb_build_object('slug', c.slug, 'name', c.display_name, 'bio', c.bio, 'avatarPath', c.avatar_path),
    'variants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.id,
        'color', case when co.id is null then null else jsonb_build_object('id', co.id, 'name', jsonb_build_object('fr', co.name_fr, 'ar', co.name_ar, 'en', co.name_en), 'hex', co.hex) end,
        'size', case when so.id is null then null else jsonb_build_object('id', so.id, 'name', jsonb_build_object('fr', so.name_fr, 'ar', so.name_ar, 'en', so.name_en)) end,
        'price', private.marketplace_price(p.product_key, v.size_option_id)
      ) order by co.sort_order nulls first, so.sort_order nulls first)
      from public.creator_product_variants v
      left join public.studio_options co on co.id = v.color_option_id
      left join public.studio_options so on so.id = v.size_option_id
      where v.revision_id = p.published_revision_id and v.is_active
        and (co.id is null or co.is_active) and (so.id is null or so.is_active)
    ), '[]'::jsonb)
  )
  from public.creator_products p
  join public.creators c on c.id = p.creator_id
  where c.slug = lower(p_creator_slug) and c.status = 'active'
    and p.slug = lower(p_product_slug) and p.status = 'published';
$$;
revoke execute on function public.shop_product(text, text) from public;
grant execute on function public.shop_product(text, text) to anon, authenticated;

-- Every public shop address, for proxy.ts to answer a real 404 before the page streams
-- (same reason as lib/entity-slug-index.ts): "creator" and "creator/product" strings.
create or replace function public.shop_slugs()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'creators', coalesce((
      select jsonb_agg(c.slug) from public.creators c where c.status = 'active' and c.slug is not null
    ), '[]'::jsonb),
    'products', coalesce((
      select jsonb_agg(c.slug || '/' || p.slug)
      from public.creator_products p
      join public.creators c on c.id = p.creator_id and c.status = 'active' and c.slug is not null
      where p.status = 'published'
    ), '[]'::jsonb)
  );
$$;
revoke execute on function public.shop_slugs() from public;
grant execute on function public.shop_slugs() to anon, authenticated;

-- Cart lines priced by the server: [{ "variantId", "quantity" }] → lines + subtotal.
-- Unavailable variants come back with available = false and no price.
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
  return jsonb_build_object('lines', v_lines, 'subtotal', v_subtotal);
end;
$$;
revoke execute on function public.shop_cart_quote(jsonb) from public;
grant execute on function public.shop_cart_quote(jsonb) to anon, authenticated;

-- A visitor followed a creator link: record the click (hashed IP only) and say where to go.
-- Returns null for an unknown or disabled link. Above 60 clicks per IP hash in 10 minutes the
-- click is not recorded (click_id null) but the visitor is still sent on.
create or replace function public.record_creator_link_click(p_code text, p_ip_hash text, submission_key text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_link public.creator_links;
  v_creator_slug text;
  v_product_slug text;
  v_click uuid;
  v_days integer;
begin
  perform private.check_submission_key(submission_key);
  if p_ip_hash is not null and p_ip_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;

  select l.* into v_link from public.creator_links l where l.code = lower(p_code) and l.is_active;
  if v_link.id is null then return null; end if;

  select c.slug into v_creator_slug from public.creators c
  where c.id = v_link.creator_id and c.status = 'active' and c.slug is not null;
  if v_creator_slug is null then return null; end if;

  if v_link.product_id is not null then
    select p.slug into v_product_slug from public.creator_products p
    where p.id = v_link.product_id and p.status = 'published';
  end if;

  if p_ip_hash is null or (
    select count(*) from public.creator_link_clicks k
    where k.ip_hash = p_ip_hash and k.created_at > now() - interval '10 minutes'
  ) < 60 then
    insert into public.creator_link_clicks (link_id, creator_id, product_id, ip_hash)
    values (v_link.id, v_link.creator_id, case when v_product_slug is null then null else v_link.product_id end, p_ip_hash)
    returning id into v_click;
  end if;

  select coalesce(nullif(value, '')::integer, 30) into v_days from private.app_config where key = 'creator_attribution_days';
  return jsonb_build_object(
    'clickId', v_click, 'creatorSlug', v_creator_slug, 'productSlug', v_product_slug, 'days', coalesce(v_days, 30));
end;
$$;
revoke execute on function public.record_creator_link_click(text, text, text) from public;
grant execute on function public.record_creator_link_click(text, text, text) to anon, authenticated;

-- ─── 8. Creator RPC: shop overview in the workspace ──────────────────────────
-- The creator's products (every status), links and click counts. Creates the main link the
-- first time an active creator opens it.
create or replace function public.creator_shop_overview()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_creator public.creators;
begin
  select c.* into v_creator from public.creators c where c.id = (select auth.uid());
  if v_creator.id is null or not private.is_active_creator() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if not exists (select 1 from public.creator_links l where l.creator_id = v_creator.id and l.product_id is null) then
    for attempt in 1..5 loop
      begin
        insert into public.creator_links (creator_id, code) values (v_creator.id, private.new_creator_link_code());
        exit;
      exception when unique_violation then
        if exists (select 1 from public.creator_links l where l.creator_id = v_creator.id and l.product_id is null) then exit; end if;
      end;
    end loop;
  end if;

  return jsonb_build_object(
    'storeSlug', v_creator.slug,
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'slug', p.slug, 'productKey', p.product_key, 'status', p.status,
        'title', jsonb_build_object('fr', p.title_fr, 'ar', p.title_ar, 'en', p.title_en),
        'statusReason', p.status_reason, 'publishedAt', p.published_at
      ) order by p.updated_at desc)
      from public.creator_products p where p.creator_id = v_creator.id and p.status <> 'removed'
    ), '[]'::jsonb),
    'links', coalesce((
      select jsonb_agg(jsonb_build_object(
        'code', l.code, 'isActive', l.is_active, 'productSlug', p.slug,
        'clicks30d', (select count(*) from public.creator_link_clicks k where k.link_id = l.id and k.created_at > now() - interval '30 days'),
        'clicksTotal', (select count(*) from public.creator_link_clicks k where k.link_id = l.id)
      ) order by l.product_id nulls first, l.created_at)
      from public.creator_links l left join public.creator_products p on p.id = l.product_id
      where l.creator_id = v_creator.id
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.creator_shop_overview() from public, anon;
grant execute on function public.creator_shop_overview() to authenticated;

-- ─── 9. Row Level Security & grants ──────────────────────────────────────────
alter table public.creator_products enable row level security;
alter table public.creator_product_revisions enable row level security;
alter table public.creator_product_variants enable row level security;
alter table public.marketplace_prices enable row level security;
alter table public.creator_links enable row level security;
alter table public.creator_link_clicks enable row level security;

-- No direct writes and no anonymous reads: visitors use the RPCs above.
revoke insert, update, delete, truncate on
  public.creator_products, public.creator_product_revisions, public.creator_product_variants,
  public.marketplace_prices, public.creator_links, public.creator_link_clicks
  from anon, authenticated;
revoke select on
  public.creator_products, public.creator_product_revisions, public.creator_product_variants,
  public.marketplace_prices, public.creator_links, public.creator_link_clicks
  from anon;

create policy "creator_products: staff read" on public.creator_products
  for select to authenticated
  using ((select private.can('creators.manage')) or (select private.can('creators.products.review')));
create policy "creator_products: creator reads own" on public.creator_products
  for select to authenticated
  using (creator_id = (select auth.uid()));

create policy "creator_product_revisions: staff read" on public.creator_product_revisions
  for select to authenticated
  using ((select private.can('creators.manage')) or (select private.can('creators.products.review')));
create policy "creator_product_revisions: creator reads own" on public.creator_product_revisions
  for select to authenticated
  using (product_id in (select p.id from public.creator_products p where p.creator_id = (select auth.uid())));

create policy "creator_product_variants: staff read" on public.creator_product_variants
  for select to authenticated
  using ((select private.can('creators.manage')) or (select private.can('creators.products.review')));
create policy "creator_product_variants: creator reads own" on public.creator_product_variants
  for select to authenticated
  using (revision_id in (
    select r.id from public.creator_product_revisions r
    join public.creator_products p on p.id = r.product_id
    where p.creator_id = (select auth.uid())
  ));

create policy "marketplace_prices: managers read" on public.marketplace_prices
  for select to authenticated
  using ((select private.can('creators.manage')));

create policy "creator_links: staff read" on public.creator_links
  for select to authenticated
  using ((select private.can('creators.manage')));
create policy "creator_links: creator reads own" on public.creator_links
  for select to authenticated
  using (creator_id = (select auth.uid()));

-- Clicks carry IP hashes: staff only. Creators get counts through creator_shop_overview().
create policy "creator_link_clicks: managers read" on public.creator_link_clicks
  for select to authenticated
  using ((select private.can('creators.manage')));

-- ─── 10. Audit trail (clicks are high-volume analytics, not audited) ─────────
create trigger audit_creator_products after insert or update or delete on public.creator_products
  for each row execute function audit.capture('id');
create trigger audit_creator_product_revisions after insert or update or delete on public.creator_product_revisions
  for each row execute function audit.capture('id');
create trigger audit_creator_product_variants after insert or update or delete on public.creator_product_variants
  for each row execute function audit.capture('id');
create trigger audit_marketplace_prices after insert or update or delete on public.marketplace_prices
  for each row execute function audit.capture('id');
create trigger audit_creator_links after insert or update or delete on public.creator_links
  for each row execute function audit.capture('id');
