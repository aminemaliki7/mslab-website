-- Print files for shop orders (owner request 2026-12-05: "the admin should receive the exact
-- design to print").
--
-- Every creator product prints its design's file (creator_designs.file_path, private bucket
-- creator-files). House products (MSLAB Originals) had none: staff attach one, which creates the
-- design row and links the product. Staff can also replace a creator's file with a print-ready
-- version. The order page lists, per line, the product, colour, size and the file to print.
--
-- 1. Storage: reviewers upload / remove print files under <creator_id>/print/; sales staff read
--    the design files (only files a design uses).
-- 2. set_product_print_file (staff, creators.products.review).
-- 3. sale_print_files (staff, business.read): what to print for each line of an order.

-- ─── 1. Storage policies (bucket creator-files) ──────────────────────────────
create policy "creator-files: reviewers upload print files" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'creator-files'
    and (storage.foldername(name))[2] = 'print'
    and (select private.can('creators.products.review'))
  );
create policy "creator-files: reviewers delete unused print files" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'creator-files'
    and (storage.foldername(name))[2] = 'print'
    and (select private.can('creators.products.review'))
    and not exists (select 1 from public.creator_designs d where d.file_path = name)
  );
create policy "creator-files: sales staff read design files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'creator-files'
    and (select private.can('business.read'))
    and exists (select 1 from public.creator_designs d where d.file_path = name)
  );

-- ─── 2. Attach or replace a product's print file ─────────────────────────────
-- The file is already uploaded to <creator_id>/print/… by the server action. Returns
-- { designId, previousPath } (previousPath: the file it replaced, or null).
create or replace function public.set_product_print_file(
  p_product uuid,
  p_file_path text,
  p_file_name text,
  p_mime_type text,
  p_size_bytes integer,
  p_width integer,
  p_height integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product public.creator_products;
  v_design uuid;
  v_previous text;
  v_slug text;
  v_n integer := 1;
begin
  if not private.can('creators.products.review') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_product from public.creator_products where id = p_product for update;
  if not found then
    raise exception 'product_not_found' using errcode = 'P0002';
  end if;
  if p_file_path is null or p_file_path not like v_product.creator_id::text || '/print/%'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'creator-files' and o.name = p_file_path) then
    raise exception 'file_not_found' using errcode = 'P0002';
  end if;

  if v_product.design_id is not null then
    select d.file_path into v_previous from public.creator_designs d where d.id = v_product.design_id for update;
    update public.creator_designs
    set file_path = p_file_path, file_name = left(p_file_name, 255), mime_type = p_mime_type,
        size_bytes = p_size_bytes, width = p_width, height = p_height
    where id = v_product.design_id;
    return jsonb_build_object('designId', v_product.design_id, 'previousPath', v_previous);
  end if;

  -- House product (no design yet): create the approved design and link the product.
  v_slug := v_product.slug;
  while exists (select 1 from public.creator_designs d where d.creator_id = v_product.creator_id and d.slug = v_slug) loop
    v_n := v_n + 1;
    v_slug := left(v_product.slug, 56) || '-' || v_n;
  end loop;
  insert into public.creator_designs (
    creator_id, slug, title, description, file_path, file_name, mime_type, size_bytes, width, height,
    status, reviewed_by, reviewed_at
  ) values (
    v_product.creator_id, v_slug, v_product.title_fr, v_product.description_fr, p_file_path, left(p_file_name, 255),
    p_mime_type, p_size_bytes, p_width, p_height, 'approved', (select auth.uid()), now()
  ) returning id into v_design;
  insert into public.creator_design_requests (design_id, product_key, color_option_ids, product_id)
  values (
    v_design, v_product.product_key,
    coalesce((
      select array_agg(distinct v.color_option_id) from public.creator_product_variants v
      where v.revision_id = v_product.published_revision_id and v.color_option_id is not null
    ), '{}'),
    v_product.id
  );
  update public.creator_products set design_id = v_design where id = v_product.id;
  return jsonb_build_object('designId', v_design, 'previousPath', null);
end;
$$;
revoke all on function public.set_product_print_file(uuid, text, text, text, integer, integer, integer) from public, anon;
grant execute on function public.set_product_print_file(uuid, text, text, text, integer, integer, integer) to authenticated;

-- ─── 3. What to print for each line of an order ──────────────────────────────
create or replace function public.sale_print_files(p_sale uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when not private.can('business.read') then null else coalesce(jsonb_agg(jsonb_build_object(
    'itemId', i.id,
    'position', i.position,
    'quantity', i.quantity,
    'productId', p.id,
    'productKey', p.product_key,
    'productSlug', p.slug,
    'title', p.title_fr,
    'creator', jsonb_build_object('name', c.display_name, 'slug', c.slug, 'isHouse', c.is_house),
    'color', case when co.id is null then null else jsonb_build_object('name', co.name_fr, 'hex', co.hex) end,
    'size', so.name_fr,
    'mockups', r.mockups,
    'design', case when d.id is null then null else jsonb_build_object(
      'id', d.id, 'title', d.title, 'filePath', d.file_path, 'fileName', d.file_name,
      'mimeType', d.mime_type, 'sizeBytes', d.size_bytes, 'width', d.width, 'height', d.height) end
  ) order by i.position), '[]'::jsonb) end
  from public.business_sale_items i
  join public.creator_product_variants v on v.id = i.creator_variant_id
  join public.creator_product_revisions r on r.id = v.revision_id
  join public.creator_products p on p.id = r.product_id
  join public.creators c on c.id = p.creator_id
  left join public.studio_options co on co.id = v.color_option_id
  left join public.studio_options so on so.id = v.size_option_id
  left join public.creator_designs d on d.id = p.design_id
  where i.sale_id = p_sale;
$$;
revoke all on function public.sale_print_files(uuid) from public, anon;
grant execute on function public.sale_print_files(uuid) to authenticated;
