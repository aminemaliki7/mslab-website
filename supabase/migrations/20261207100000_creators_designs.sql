-- MSLAB Creators — design submissions (owner decision 2026-12-05, replaces the creator-side
-- Studio editor of docs/CREATOR_SHOP_PROPOSAL.md §2.1).
--
-- The creator uploads a DESIGN only (artwork file + title) and picks the MSLAB products it should
-- go on (T-shirt, hoodie, mug, tote bag) and, per product, the colours they want among MSLAB's
-- configured colours. MSLAB makes the products itself (placement, sizes, photos) and publishes
-- them. Every design gets its own tracking link (/c/<code>) that opens the public design page
-- (all products made from that design) once one is published, and the creator's page before.
--
-- What this adds:
--  * creator_designs (one row per uploaded design) and creator_design_requests (the products the
--    creator chose for it, with colours, and the creator product MSLAB made from it);
--  * private bucket creator-files (<creator_id>/<file>) written by active creators, read by staff;
--  * staff upload of product photos to catalog/creators/…;
--  * creator RPC creator_submit_design; staff RPCs review_creator_design,
--    publish_design_product, set_creator_product_status; public RPC shop_design;
--  * creator_links.design_id, and new versions of creator_shop_overview, shop_slugs and
--    record_creator_link_click that know about design links.
--
-- Additive: no row is changed or removed. Every new table has RLS; writes go through RPCs.

-- ─── 1. Types ────────────────────────────────────────────────────────────────
create type public.creator_design_status as enum ('submitted', 'under_review', 'approved', 'rejected');

-- ─── 2. Designs ──────────────────────────────────────────────────────────────
create table public.creator_designs (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creators (id) on delete cascade,
  -- Public address of the design page: /<lang>/createurs/<creator>/<slug>.
  slug text not null check (char_length(slug) between 2 and 60 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  description text check (char_length(description) <= 2000),
  -- Original artwork in the private bucket creator-files: production only, never public.
  file_path text not null check (char_length(file_path) <= 300),
  file_name text not null check (char_length(file_name) between 1 and 255),
  mime_type text not null check (mime_type in ('image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'application/pdf')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 15728640),
  width integer check (width is null or width between 1 and 100000),
  height integer check (height is null or height between 1 and 100000),
  status public.creator_design_status not null default 'submitted',
  status_reason text check (char_length(status_reason) <= 1000),
  reviewed_by uuid references public.admin_profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (creator_id, slug),
  unique (id, creator_id),
  constraint creator_designs_file_in_own_folder check (file_path like creator_id::text || '/%')
);
create index creator_designs_queue_idx on public.creator_designs (status, created_at);
create trigger creator_designs_set_updated_at before update on public.creator_designs
  for each row execute function public.set_updated_at();

-- The products a design should go on (chosen by the creator), and what MSLAB made of each.
create table public.creator_design_requests (
  id uuid primary key default gen_random_uuid(),
  design_id uuid not null references public.creator_designs (id) on delete cascade,
  product_key text not null references public.studio_products (key) on delete restrict
    check (product_key in ('tshirt', 'hoodie', 'mug', 'tote')),
  -- Colours the creator wants (public.studio_options, kind 'color', same product). Empty = MSLAB chooses.
  color_option_ids uuid[] not null default '{}' check (cardinality(color_option_ids) <= 20),
  -- The creator product MSLAB made from this request (set by publish_design_product).
  product_id uuid references public.creator_products (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (design_id, product_key)
);
create index creator_design_requests_product_idx on public.creator_design_requests (product_id) where product_id is not null;

-- Products made from a design point back to it (null for any other product).
alter table public.creator_products add column design_id uuid;
alter table public.creator_products
  add constraint creator_products_design_fk foreign key (design_id, creator_id)
  references public.creator_designs (id, creator_id);
create index creator_products_design_idx on public.creator_products (design_id) where design_id is not null;

-- ─── 3. Design tracking links ────────────────────────────────────────────────
alter table public.creator_links add column design_id uuid;
alter table public.creator_links
  add constraint creator_links_design_fk foreign key (design_id, creator_id)
  references public.creator_designs (id, creator_id) on delete cascade;
alter table public.creator_links
  add constraint creator_links_one_target check (product_id is null or design_id is null);
-- The "main link" is the one with neither a product nor a design.
drop index public.creator_links_one_main;
create unique index creator_links_one_main on public.creator_links (creator_id) where product_id is null and design_id is null;
create unique index creator_links_one_per_design on public.creator_links (design_id) where design_id is not null;

-- ─── 4. Storage ──────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('creator-files', 'creator-files', false, 15728640,
        array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'application/pdf'])
on conflict (id) do nothing;

-- An active creator may add files to their own folder only, at most 30 a day.
create or replace function private.creator_may_upload(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_active_creator()
    and (storage.foldername(object_name))[1] = (select auth.uid())::text
    and (
      select count(*) from storage.objects o
      where o.bucket_id = 'creator-files' and o.owner_id = (select auth.uid())::text
        and o.created_at > now() - interval '1 day'
    ) < 30;
$$;
revoke execute on function private.creator_may_upload(text) from public, anon;
grant execute on function private.creator_may_upload(text) to authenticated;

create policy "creator-files: creator uploads to own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'creator-files' and private.creator_may_upload(name));
create policy "creator-files: creator reads own folder" on storage.objects
  for select to authenticated
  using (bucket_id = 'creator-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- A file no design uses yet (the submission failed after the upload) can be removed again.
create policy "creator-files: creator deletes unused own file" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'creator-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (select 1 from public.creator_designs d where d.file_path = name)
  );
create policy "creator-files: staff read" on storage.objects
  for select to authenticated
  using (bucket_id = 'creator-files' and ((select private.can('creators.manage')) or (select private.can('creators.products.review'))));

-- Product photos MSLAB makes from a design: public catalog bucket, folder creators/.
create policy "catalog: creator reviewers upload creators" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'catalog' and (storage.foldername(name))[1] = 'creators' and (select private.can('creators.products.review')));
create policy "catalog: creator reviewers delete creators" on storage.objects
  for delete to authenticated
  using (bucket_id = 'catalog' and (storage.foldername(name))[1] = 'creators' and (select private.can('creators.products.review')));

-- ─── 5. Creator RPC: submit a design ─────────────────────────────────────────
-- p_products: [{ "productKey": "tshirt", "colorIds": ["<uuid>", …] }, …] (1 to 4 products).
-- The file must already be in the creator's folder (uploaded by the server action).
-- Returns { id, slug, code }.
create or replace function public.creator_submit_design(
  p_title text,
  p_description text,
  p_slug text,
  p_file_path text,
  p_file_name text,
  p_mime_type text,
  p_size_bytes integer,
  p_width integer,
  p_height integer,
  p_products jsonb
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.current_creator_id();
  v_base text := left(coalesce(nullif(lower(btrim(p_slug)), ''), 'design'), 50);
  v_slug text;
  v_design uuid;
  v_code text;
  v_item jsonb;
  v_key text;
  v_colors uuid[];
  v_keys text[] := '{}';
begin
  if v_uid is null or not private.is_active_creator() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_base !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then v_base := 'design'; end if;
  if jsonb_typeof(p_products) <> 'array' or jsonb_array_length(p_products) not between 1 and 4 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;
  if p_file_path is null or p_file_path not like v_uid::text || '/%' or not exists (
    select 1 from storage.objects o where o.bucket_id = 'creator-files' and o.name = p_file_path and o.owner_id = v_uid::text
  ) then
    raise exception 'file_missing' using errcode = 'P0001';
  end if;
  if (select count(*) from public.creator_designs d where d.creator_id = v_uid and d.created_at > now() - interval '1 day') >= 20 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  -- Unique address among the creator's designs: soleil, soleil-2, soleil-3…
  v_slug := v_base;
  for i in 2..200 loop
    exit when not exists (select 1 from public.creator_designs d where d.creator_id = v_uid and d.slug = v_slug);
    v_slug := v_base || '-' || i;
  end loop;

  insert into public.creator_designs (creator_id, slug, title, description, file_path, file_name, mime_type, size_bytes, width, height)
  values (v_uid, v_slug, btrim(p_title), nullif(btrim(coalesce(p_description, '')), ''), p_file_path, p_file_name, p_mime_type,
          p_size_bytes, p_width, p_height)
  returning id into v_design;

  for v_item in select value from jsonb_array_elements(p_products) loop
    v_key := v_item->>'productKey';
    if v_key is null or v_key = any (v_keys) then
      raise exception 'invalid_payload' using errcode = '22023';
    end if;
    v_keys := v_keys || v_key;
    begin
      select coalesce(array_agg(distinct x::uuid), '{}') into v_colors
      from jsonb_array_elements_text(coalesce(v_item->'colorIds', '[]'::jsonb)) x;
    exception when others then
      raise exception 'invalid_payload' using errcode = '22023';
    end;
    if exists (
      select 1 from unnest(v_colors) c
      where not exists (
        select 1 from public.studio_options o
        where o.id = c and o.kind = 'color' and o.product_key = v_key and o.is_active
      )
    ) then
      raise exception 'invalid_color' using errcode = '23514';
    end if;
    insert into public.creator_design_requests (design_id, product_key, color_option_ids)
    values (v_design, v_key, v_colors);
  end loop;

  for attempt in 1..5 loop
    begin
      v_code := private.new_creator_link_code();
      insert into public.creator_links (creator_id, design_id, code) values (v_uid, v_design, v_code);
      exit;
    exception when unique_violation then
      v_code := null;
    end;
  end loop;

  return jsonb_build_object('id', v_design, 'slug', v_slug, 'code', v_code);
end;
$$;
revoke execute on function public.creator_submit_design(text, text, text, text, text, text, integer, integer, integer, jsonb) from public, anon;
grant execute on function public.creator_submit_design(text, text, text, text, text, text, integer, integer, integer, jsonb) to authenticated;

-- ─── 6. Creator RPC: shop overview, now with designs ─────────────────────────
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

  if not exists (
    select 1 from public.creator_links l where l.creator_id = v_creator.id and l.product_id is null and l.design_id is null
  ) then
    for attempt in 1..5 loop
      begin
        insert into public.creator_links (creator_id, code) values (v_creator.id, private.new_creator_link_code());
        exit;
      exception when unique_violation then
        if exists (
          select 1 from public.creator_links l where l.creator_id = v_creator.id and l.product_id is null and l.design_id is null
        ) then exit; end if;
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
        'code', l.code, 'isActive', l.is_active, 'productSlug', p.slug, 'designSlug', d.slug,
        'clicks30d', (select count(*) from public.creator_link_clicks k where k.link_id = l.id and k.created_at > now() - interval '30 days'),
        'clicksTotal', (select count(*) from public.creator_link_clicks k where k.link_id = l.id)
      ) order by (l.product_id is null and l.design_id is null) desc, l.created_at)
      from public.creator_links l
      left join public.creator_products p on p.id = l.product_id
      left join public.creator_designs d on d.id = l.design_id
      where l.creator_id = v_creator.id
    ), '[]'::jsonb),
    'designs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'slug', d.slug, 'title', d.title, 'status', d.status, 'statusReason', d.status_reason,
        'fileName', d.file_name, 'filePath', d.file_path, 'mimeType', d.mime_type, 'createdAt', d.created_at,
        'products', coalesce((
          select jsonb_agg(jsonb_build_object(
            'productKey', r.product_key,
            'colors', coalesce((
              select jsonb_agg(jsonb_build_object(
                'id', o.id, 'name', jsonb_build_object('fr', o.name_fr, 'ar', o.name_ar, 'en', o.name_en), 'hex', o.hex
              ) order by o.sort_order)
              from public.studio_options o where o.id = any (r.color_option_ids)
            ), '[]'::jsonb),
            'productSlug', p.slug,
            'productStatus', p.status
          ) order by r.created_at)
          from public.creator_design_requests r
          left join public.creator_products p on p.id = r.product_id
          where r.design_id = d.id
        ), '[]'::jsonb)
      ) order by d.created_at desc)
      from public.creator_designs d where d.creator_id = v_creator.id
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.creator_shop_overview() from public, anon;
grant execute on function public.creator_shop_overview() to authenticated;

-- ─── 7. Staff RPCs ───────────────────────────────────────────────────────────
-- p_action: 'start_review' | 'approve' | 'reject' (reason required, shown to the creator).
create or replace function public.review_creator_design(p_id uuid, p_action text, p_reason text default null)
returns public.creator_design_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_design public.creator_designs%rowtype;
  v_to public.creator_design_status;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not private.can('creators.products.review') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_design from public.creator_designs where id = p_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  v_to := case p_action
    when 'start_review' then 'under_review'
    when 'approve' then 'approved'
    when 'reject' then 'rejected'
  end::public.creator_design_status;
  if v_to is null then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;
  if v_design.status in ('approved', 'rejected')
     or (v_to = 'under_review' and v_design.status <> 'submitted') then
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;
  if v_to = 'rejected' and char_length(coalesce(v_reason, '')) < 5 then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;

  update public.creator_designs
  set status = v_to,
      status_reason = case when v_to = 'rejected' then v_reason end,
      reviewed_by = case when v_to in ('approved', 'rejected') then (select auth.uid()) else reviewed_by end,
      reviewed_at = case when v_to in ('approved', 'rejected') then now() else reviewed_at end
  where id = p_id;
  -- A rejected design's link stops working.
  if v_to = 'rejected' then
    update public.creator_links set is_active = false where design_id = p_id;
  end if;
  return v_to;
end;
$$;
revoke execute on function public.review_creator_design(uuid, text, text) from public, anon;
grant execute on function public.review_creator_design(uuid, text, text) to authenticated;

-- MSLAB makes (or updates) the product a creator asked for and publishes it.
-- p_mockups: [{ "view": "front", "path": "creators/<creator>/<design>/…", "width", "height" }] (1–6),
-- uploaded to the catalog bucket first. Variants = colours × sizes (MSLAB's Studio options of the
-- product; none = one variant). A new call adds a revision and switches the published one.
create or replace function public.publish_design_product(
  p_request_id uuid,
  p_title_fr text,
  p_title_ar text,
  p_title_en text,
  p_description_fr text,
  p_description_ar text,
  p_description_en text,
  p_mockups jsonb,
  p_color_ids uuid[],
  p_size_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.creator_design_requests%rowtype;
  v_design public.creator_designs%rowtype;
  v_product uuid;
  v_revision uuid;
  v_number integer;
  v_base text;
  v_slug text;
  v_prefix text;
  v_mockup jsonb;
  v_colors uuid[] := coalesce(p_color_ids, '{}');
  v_sizes uuid[] := coalesce(p_size_ids, '{}');
begin
  if not private.can('creators.products.review') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_request from public.creator_design_requests where id = p_request_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into v_design from public.creator_designs where id = v_request.design_id for update;
  if v_design.status <> 'approved' then
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_title_fr, ''))) < 2 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;

  -- Photos: only files under this design's folder in catalog/creators/.
  v_prefix := 'creators/' || v_design.creator_id || '/' || v_design.id || '/';
  if jsonb_typeof(p_mockups) <> 'array' or jsonb_array_length(p_mockups) not between 1 and 6 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;
  for v_mockup in select value from jsonb_array_elements(p_mockups) loop
    if jsonb_typeof(v_mockup) <> 'object' or coalesce(v_mockup->>'path', '') not like v_prefix || '%'
       or char_length(v_mockup->>'path') > 300 then
      raise exception 'invalid_payload' using errcode = '22023';
    end if;
  end loop;
  if cardinality(v_colors) * greatest(cardinality(v_sizes), 1) > 200 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;

  v_product := v_request.product_id;
  if v_product is null then
    v_base := left(v_design.slug, 50) || '-' || v_request.product_key;
    v_slug := v_base;
    for i in 2..200 loop
      exit when not exists (select 1 from public.creator_products p where p.creator_id = v_design.creator_id and p.slug = v_slug);
      v_slug := v_base || '-' || i;
    end loop;
    insert into public.creator_products (creator_id, design_id, product_key, slug, title_fr, title_ar, title_en,
                                         description_fr, description_ar, description_en, status)
    values (v_design.creator_id, v_design.id, v_request.product_key, v_slug, btrim(p_title_fr),
            nullif(btrim(coalesce(p_title_ar, '')), ''), nullif(btrim(coalesce(p_title_en, '')), ''),
            nullif(btrim(coalesce(p_description_fr, '')), ''), nullif(btrim(coalesce(p_description_ar, '')), ''),
            nullif(btrim(coalesce(p_description_en, '')), ''), 'approved')
    returning id into v_product;
    update public.creator_design_requests set product_id = v_product where id = v_request.id;
  else
    update public.creator_products
    set title_fr = btrim(p_title_fr),
        title_ar = nullif(btrim(coalesce(p_title_ar, '')), ''),
        title_en = nullif(btrim(coalesce(p_title_en, '')), ''),
        description_fr = nullif(btrim(coalesce(p_description_fr, '')), ''),
        description_ar = nullif(btrim(coalesce(p_description_ar, '')), ''),
        description_en = nullif(btrim(coalesce(p_description_en, '')), '')
    where id = v_product;
  end if;

  select coalesce(max(r.number), 0) + 1 into v_number from public.creator_product_revisions r where r.product_id = v_product;
  insert into public.creator_product_revisions (product_id, number, design, artwork_paths, mockups, submitted_at)
  values (
    v_product, v_number,
    jsonb_build_object('version', 1, 'source', 'design-upload', 'designId', v_design.id, 'product', v_request.product_key,
                       'file', jsonb_build_object('name', v_design.file_name, 'type', v_design.mime_type,
                                                  'width', v_design.width, 'height', v_design.height)),
    array[v_design.file_path], p_mockups, now()
  )
  returning id into v_revision;

  -- The variant trigger checks every option belongs to this product and has the right kind.
  insert into public.creator_product_variants (revision_id, color_option_id, size_option_id)
  select v_revision, c, s
  from unnest(case when cardinality(v_colors) = 0 then array[null::uuid] else v_colors end) c
  cross join unnest(case when cardinality(v_sizes) = 0 then array[null::uuid] else v_sizes end) s
  on conflict do nothing;

  update public.creator_products
  set published_revision_id = v_revision, published_at = coalesce(published_at, now()), status = 'published', status_reason = null
  where id = v_product;
  return v_product;
end;
$$;
revoke execute on function public.publish_design_product(uuid, text, text, text, text, text, text, jsonb, uuid[], uuid[]) from public, anon;
grant execute on function public.publish_design_product(uuid, text, text, text, text, text, text, jsonb, uuid[], uuid[]) to authenticated;

-- Pause, resume or remove a published creator product (reason kept for the creator).
create or replace function public.set_creator_product_status(p_product uuid, p_status text, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product public.creator_products%rowtype;
begin
  if not private.can('creators.products.review') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_product from public.creator_products where id = p_product for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_status not in ('published', 'paused', 'removed')
     or (p_status = 'published' and v_product.published_revision_id is null) then
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;
  update public.creator_products
  set status = p_status::public.creator_product_status,
      status_reason = case when p_status = 'published' then null else nullif(btrim(coalesce(p_reason, '')), '') end
  where id = p_product;
end;
$$;
revoke execute on function public.set_creator_product_status(uuid, text, text) from public, anon;
grant execute on function public.set_creator_product_status(uuid, text, text) to authenticated;

-- ─── 8. Public RPCs ──────────────────────────────────────────────────────────
-- A design page exists while the design is approved and at least one of its products is published.
create or replace function private.design_is_public(p_design uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.creator_designs d
    join public.creators c on c.id = d.creator_id and c.status = 'active' and c.slug is not null
    join public.creator_products p on p.design_id = d.id and p.status = 'published'
    where d.id = p_design and d.status = 'approved'
  );
$$;
revoke execute on function private.design_is_public(uuid) from public, anon, authenticated;

create or replace function public.shop_design(p_creator_slug text, p_design_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'slug', d.slug, 'title', d.title, 'description', d.description,
    'creator', jsonb_build_object('slug', c.slug, 'name', c.display_name, 'bio', c.bio, 'avatarPath', c.avatar_path),
    'products', coalesce((
      select jsonb_agg(private.shop_product_card(p.id) order by p.published_at)
      from public.creator_products p where p.design_id = d.id and p.status = 'published'
    ), '[]'::jsonb)
  )
  from public.creator_designs d
  join public.creators c on c.id = d.creator_id
  where c.slug = lower(p_creator_slug) and c.status = 'active'
    and d.slug = lower(p_design_slug) and private.design_is_public(d.id);
$$;
revoke execute on function public.shop_design(text, text) from public;
grant execute on function public.shop_design(text, text) to anon, authenticated;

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
    ), '[]'::jsonb),
    'designs', coalesce((
      select jsonb_agg(c.slug || '/' || d.slug)
      from public.creator_designs d
      join public.creators c on c.id = d.creator_id
      where private.design_is_public(d.id)
    ), '[]'::jsonb)
  );
$$;
revoke execute on function public.shop_slugs() from public;
grant execute on function public.shop_slugs() to anon, authenticated;

-- Same as before, plus design links: designSlug when the design page is public.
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
  v_design_slug text;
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
  if v_link.design_id is not null and private.design_is_public(v_link.design_id) then
    select d.slug into v_design_slug from public.creator_designs d where d.id = v_link.design_id;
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
    'clickId', v_click, 'creatorSlug', v_creator_slug, 'productSlug', v_product_slug, 'designSlug', v_design_slug,
    'days', coalesce(v_days, 30));
end;
$$;
revoke execute on function public.record_creator_link_click(text, text, text) from public;
grant execute on function public.record_creator_link_click(text, text, text) to anon, authenticated;

-- ─── 9. Row Level Security & grants ──────────────────────────────────────────
alter table public.creator_designs enable row level security;
alter table public.creator_design_requests enable row level security;

revoke insert, update, delete, truncate on public.creator_designs, public.creator_design_requests from anon, authenticated;
revoke select on public.creator_designs, public.creator_design_requests from anon;

create policy "creator_designs: staff read" on public.creator_designs
  for select to authenticated
  using ((select private.can('creators.manage')) or (select private.can('creators.products.review')));
create policy "creator_designs: creator reads own" on public.creator_designs
  for select to authenticated
  using (creator_id = (select auth.uid()));

create policy "creator_design_requests: staff read" on public.creator_design_requests
  for select to authenticated
  using ((select private.can('creators.manage')) or (select private.can('creators.products.review')));
create policy "creator_design_requests: creator reads own" on public.creator_design_requests
  for select to authenticated
  using (design_id in (select d.id from public.creator_designs d where d.creator_id = (select auth.uid())));

-- ─── 10. Audit trail ─────────────────────────────────────────────────────────
create trigger audit_creator_designs after insert or update or delete on public.creator_designs
  for each row execute function audit.capture('id');
create trigger audit_creator_design_requests after insert or update or delete on public.creator_design_requests
  for each row execute function audit.capture('id');
