-- ═══════════════════════════════════════════════════════════════════════════════
-- Migration B — orders & production (ADR-029, docs/ADMIN_REORGANISATION.md §6 step 4)
--
--  1. Order lifecycle gets a quality-control step: new → confirmed → in_production →
--     quality_check → ready → delivered (cancelled unchanged).
--  2. Orders get an assigned member, a promised delivery date and production details
--     (editable by business.sales.manage through the existing RLS update policy).
--  3. Internal comments on an order (business_sale_events 'comment', insert-only, via RPC).
--  4. The website request linked to a sale follows the sale's status, so the customer's public
--     order tracking (track_quotation) shows the real progress.
--  5. Reporting functions count every not-finished status as open (no hard-coded list).
--
-- Additive only: no column dropped, no data rewritten except the request statuses of sales that
-- are already linked (none on mslab-dev today). Apply only with the owner's explicit approval.
-- ═══════════════════════════════════════════════════════════════════════════════

-- ─── 1. Quality-control status ────────────────────────────────────────────────
-- Not used as a literal anywhere in this file (functions compare with 'delivered'/'cancelled'),
-- so the new enum value is safe inside the migration's transaction.
alter type public.business_order_status add value if not exists 'quality_check' after 'in_production';

-- ─── 2. Assignment, promised date, production details ─────────────────────────
alter table public.business_sales
  add column assigned_to uuid references public.admin_profiles (id) on delete set null,
  add column delivery_due date,
  add column production_notes text check (char_length(production_notes) <= 4000);
comment on column public.business_sales.assigned_to is 'Member responsible for producing / delivering the order (ADR-029).';
comment on column public.business_sales.delivery_due is 'Date promised to the customer (not the payment due date, which is due_date).';
comment on column public.business_sales.production_notes is 'What to produce and how (sizes, colours, finishing…), visible to the workshop.';
create index business_sales_assigned_to_idx on public.business_sales (assigned_to);
create index business_sales_delivery_due_idx on public.business_sales (delivery_due)
  where order_status not in ('delivered', 'cancelled');

-- ─── 3. Internal comments on an order ─────────────────────────────────────────
alter table public.business_sale_events drop constraint business_sale_events_event_type_check;
alter table public.business_sale_events add constraint business_sale_events_event_type_check
  check (event_type in ('created', 'status', 'payment', 'payment_void', 'cancelled', 'comment'));

create or replace function public.business_add_sale_comment(p_sale_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Gérant (manages sales) and Associés (comment permission) may comment.
  if not (private.can('business.sales.manage') or private.can('business.journal.comment')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_note, ''))) < 2 then
    raise exception 'comment_required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.business_sales where id = p_sale_id) then
    raise exception 'sale_not_found' using errcode = 'P0002';
  end if;
  insert into public.business_sale_events (sale_id, event_type, note)
  values (p_sale_id, 'comment', left(btrim(p_note), 1000));
end;
$$;
revoke execute on function public.business_add_sale_comment(uuid, text) from public, anon;
grant execute on function public.business_add_sale_comment(uuid, text) to authenticated;

-- ─── 4. Request status follows its sale (public order tracking) ───────────────
-- Mapping: new/confirmed → accepted; in_production/quality_check → in_production;
-- ready → ready; delivered → delivered; cancelled → request left as it is (staff decide).
-- quotation_requests_track_status / _log_status (existing triggers) then stamp the date and
-- write the tracking history, exactly as when staff change the status by hand.
create or replace function private.business_sync_request_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.quotation_status;
begin
  if new.quotation_request_id is null then
    return null;
  end if;
  v_target := case new.order_status::text
    when 'new' then 'accepted'
    when 'confirmed' then 'accepted'
    when 'in_production' then 'in_production'
    when 'quality_check' then 'in_production'
    when 'ready' then 'ready'
    when 'delivered' then 'delivered'
    else null
  end;
  if v_target is not null then
    update public.quotation_requests set status = v_target
    where id = new.quotation_request_id and status is distinct from v_target;
  end if;
  return null;
end;
$$;
revoke execute on function private.business_sync_request_status() from public, anon, authenticated;
create trigger business_sales_sync_request
  after insert or update of order_status, quotation_request_id on public.business_sales
  for each row execute function private.business_sync_request_status();

-- ─── 5. Reporting: every unfinished status counts as open ─────────────────────
-- Copied from 20261128100000_business_phase2.sql; only the open-orders filter changed.
create or replace function private.business_summary(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_start timestamptz := (p_from::timestamp at time zone 'Africa/Casablanca');
  v_end timestamptz := ((p_to + 1)::timestamp at time zone 'Africa/Casablanca');
  v_today date := (now() at time zone 'Africa/Casablanca')::date;
  v_revenue numeric(14, 2);
  v_sales integer;
  v_receivable_period numeric(14, 2);
  v_collected numeric(14, 2);
  v_by_method jsonb;
  v_operating numeric(14, 2);
  v_stock numeric(14, 2);
  v_investment numeric(14, 2);
  v_result jsonb;
begin
  select coalesce(sum(total), 0), count(*), coalesce(sum(balance), 0)
  into v_revenue, v_sales, v_receivable_period
  from public.business_sales
  where sold_at >= v_start and sold_at < v_end and order_status <> 'cancelled';

  select coalesce(sum(amount), 0) into v_collected
  from public.business_payments where not is_void and paid_at >= v_start and paid_at < v_end;
  select coalesce(jsonb_object_agg(method, total::text), '{}'::jsonb) into v_by_method
  from (select method, sum(amount) as total from public.business_payments
        where not is_void and paid_at >= v_start and paid_at < v_end group by method) m;

  select coalesce(sum(amount) filter (where treatment = 'operating'), 0),
         coalesce(sum(amount) filter (where treatment = 'stock_purchase'), 0),
         coalesce(sum(amount) filter (where treatment = 'investment'), 0)
  into v_operating, v_stock, v_investment
  from public.business_expenses where not is_void and expense_date between p_from and p_to;

  v_result := jsonb_build_object(
    'from', p_from,
    'to', p_to,
    'computed_at', now(),
    'revenue', v_revenue::text,
    'sales_count', v_sales,
    'collected', v_collected::text,
    'collected_by_method', v_by_method,
    'receivable_period', v_receivable_period::text,
    'receivable_total', (select coalesce(sum(balance), 0)::text from public.business_sales where order_status <> 'cancelled'),
    'expenses_operating', v_operating::text,
    'expenses_stock', v_stock::text,
    'expenses_investment', v_investment::text,
    'expenses_total', (v_operating + v_stock + v_investment)::text,
    'operating_result', (v_revenue - v_operating)::text,
    'new_customers', (select count(*) from public.business_customers where created_at >= v_start and created_at < v_end),
    'orders_completed', (select count(distinct sale_id) from public.business_sale_events
                         where event_type = 'status' and to_status = 'delivered' and created_at >= v_start and created_at < v_end),
    'orders_cancelled', (select count(*) from public.business_sale_events where event_type = 'cancelled' and created_at >= v_start and created_at < v_end),
    'orders_open', (select jsonb_object_agg(order_status, n) from (
                      select order_status, count(*) as n from public.business_sales
                      where order_status not in ('delivered', 'cancelled') group by order_status) o),
    'products_sold', (select coalesce(jsonb_agg(p order by p.revenue::numeric desc), '[]'::jsonb) from (
                        select i.product_id, max(i.description) as name, max(i.unit) as unit,
                               sum(i.quantity)::text as quantity, sum(i.line_total)::text as revenue
                        from public.business_sale_items i
                        join public.business_sales s on s.id = i.sale_id
                        where s.sold_at >= v_start and s.sold_at < v_end and s.order_status <> 'cancelled' and i.product_id is not null
                        group by i.product_id
                        order by sum(i.line_total) desc
                        limit 20) p),
    'movements', (select coalesce(jsonb_object_agg(movement_type, n), '{}'::jsonb) from (
                    select movement_type, count(*) as n from public.inventory_movements
                    where occurred_at >= v_start and occurred_at < v_end group by movement_type) m),
    'activities_count', (select count(*) from public.business_activities where occurred_at >= v_start and occurred_at < v_end),
    'production_completed', (select count(*) from public.business_activities
                             where activity_type = 'production_completed' and occurred_at >= v_start and occurred_at < v_end),
    'incidents', (select count(*) from public.business_activities
                  where activity_type = 'incident' and occurred_at >= v_start and occurred_at < v_end),
    'low_stock', (select count(*) from public.business_products
                  where not is_archived and track_stock and min_stock is not null and quantity_on_hand <= min_stock),
    'tasks_open', (select count(*) from public.business_tasks where status <> 'completed'),
    'tasks_overdue', (select count(*) from public.business_tasks where status <> 'completed' and due_date < v_today)
  );
  return v_result;
end;
$$;

revoke execute on function private.business_summary(date, date) from public, anon, authenticated;

-- Copied from 20261129100000_business_phase3.sql; only the open-orders filter changed.
create or replace function public.business_analytics(p_from date, p_to date, p_granularity text default 'day')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_start timestamptz := (p_from::timestamp at time zone 'Africa/Casablanca');
  v_end timestamptz := ((p_to + 1)::timestamp at time zone 'Africa/Casablanca');
  v_today date := (now() at time zone 'Africa/Casablanca')::date;
  v_step interval;
begin
  if not private.can('business.read') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then
    raise exception 'invalid_period' using errcode = '22023';
  end if;
  if p_granularity not in ('day', 'week', 'month') then
    raise exception 'invalid_period' using errcode = '22023';
  end if;
  v_step := ('1 ' || p_granularity)::interval;

  return jsonb_build_object(
    'from', p_from, 'to', p_to, 'granularity', p_granularity, 'computed_at', now(),

    -- Revenue / collected / operating expenses / cash out per bucket (empty buckets included).
    'series', (
      with buckets as (
        select gs::date as bucket
        from generate_series(date_trunc(p_granularity, p_from::timestamp), p_to::timestamp, v_step) gs
      ),
      s as (
        select date_trunc(p_granularity, sold_at at time zone 'Africa/Casablanca')::date as bucket, sum(total) as revenue, count(*) as n
        from public.business_sales
        where sold_at >= v_start and sold_at < v_end and order_status <> 'cancelled'
        group by 1
      ),
      p as (
        select date_trunc(p_granularity, paid_at at time zone 'Africa/Casablanca')::date as bucket, sum(amount) as collected
        from public.business_payments
        where not is_void and paid_at >= v_start and paid_at < v_end
        group by 1
      ),
      e as (
        select date_trunc(p_granularity, expense_date::timestamp)::date as bucket,
               sum(amount) filter (where treatment = 'operating') as operating, sum(amount) as cash_out
        from public.business_expenses
        where not is_void and expense_date between p_from and p_to
        group by 1
      )
      select coalesce(jsonb_agg(jsonb_build_object(
          'bucket', b.bucket,
          'revenue', coalesce(s.revenue, 0)::text,
          'sales', coalesce(s.n, 0),
          'collected', coalesce(p.collected, 0)::text,
          'operating', coalesce(e.operating, 0)::text,
          'cash_out', coalesce(e.cash_out, 0)::text
        ) order by b.bucket), '[]'::jsonb)
      from buckets b
      left join s on s.bucket = b.bucket
      left join p on p.bucket = b.bucket
      left join e on e.bucket = b.bucket
    ),

    'expenses_by_category', (
      select coalesce(jsonb_agg(x order by x.amount::numeric desc), '[]'::jsonb) from (
        select c.name as category, e.treatment, count(*) as count, sum(e.amount)::text as amount
        from public.business_expenses e
        left join public.business_categories c on c.id = e.category_id
        where not e.is_void and e.expense_date between p_from and p_to
        group by c.name, e.treatment
      ) x
    ),

    -- Revenue per product; estimated cost from the purchase cost recorded on each line.
    'sales_by_product', (
      select coalesce(jsonb_agg(x order by x.revenue::numeric desc), '[]'::jsonb) from (
        select i.product_id, coalesce(max(bp.name), max(i.description)) as name, max(i.unit) as unit,
               sum(i.quantity)::text as quantity, sum(i.line_total)::text as revenue, count(distinct i.sale_id) as sales,
               sum(round(i.quantity * i.unit_cost, 2)) filter (where i.unit_cost is not null)::text as cost,
               bool_and(i.unit_cost is not null) as cost_complete
        from public.business_sale_items i
        join public.business_sales s on s.id = i.sale_id
        left join public.business_products bp on bp.id = i.product_id
        where s.sold_at >= v_start and s.sold_at < v_end and s.order_status <> 'cancelled' and i.product_id is not null
        group by i.product_id
        order by sum(i.line_total) desc
        limit 50
      ) x
    ),
    'custom_lines', (
      select jsonb_build_object('count', count(*), 'revenue', coalesce(sum(i.line_total), 0)::text)
      from public.business_sale_items i
      join public.business_sales s on s.id = i.sale_id
      where s.sold_at >= v_start and s.sold_at < v_end and s.order_status <> 'cancelled' and i.product_id is null
    ),

    -- Current stock value at purchase cost (not period-bound).
    'inventory', (
      select coalesce(jsonb_agg(x order by x.value::numeric desc), '[]'::jsonb) from (
        select c.name as category, count(*) as products,
               coalesce(sum(round(p.quantity_on_hand * p.purchase_cost, 2)) filter (where p.purchase_cost is not null and p.quantity_on_hand > 0), 0)::text as value,
               count(*) filter (where p.purchase_cost is null) as missing_cost,
               count(*) filter (where p.min_stock is not null and p.quantity_on_hand <= p.min_stock) as low
        from public.business_products p
        left join public.business_categories c on c.id = p.category_id
        where not p.is_archived and p.track_stock
        group by c.name
      ) x
    ),

    'customers', jsonb_build_object(
      'active', (select count(distinct customer_id) from public.business_sales
                 where customer_id is not null and order_status <> 'cancelled' and sold_at >= v_start and sold_at < v_end),
      'new', (select count(*) from public.business_customers where created_at >= v_start and created_at < v_end),
      'walk_in_revenue', (select coalesce(sum(total), 0)::text from public.business_sales
                          where customer_id is null and order_status <> 'cancelled' and sold_at >= v_start and sold_at < v_end),
      'top', (select coalesce(jsonb_agg(x order by x.revenue::numeric desc), '[]'::jsonb) from (
                select c.id, c.name, count(s.id) as sales, sum(s.total)::text as revenue,
                       (select coalesce(sum(s2.balance), 0) from public.business_sales s2
                        where s2.customer_id = c.id and s2.order_status <> 'cancelled')::text as balance
                from public.business_sales s
                join public.business_customers c on c.id = s.customer_id
                where s.order_status <> 'cancelled' and s.sold_at >= v_start and s.sold_at < v_end
                group by c.id, c.name
                order by sum(s.total) desc
                limit 20) x)
    ),

    -- What customers still owe today, by age of the sale (not period-bound).
    'receivables_ageing', (
      select jsonb_object_agg(bucket, jsonb_build_object('count', n, 'amount', amount::text)) from (
        select case
                 when v_today - (sold_at at time zone 'Africa/Casablanca')::date <= 30 then '0_30'
                 when v_today - (sold_at at time zone 'Africa/Casablanca')::date <= 60 then '31_60'
                 when v_today - (sold_at at time zone 'Africa/Casablanca')::date <= 90 then '61_90'
                 else '90_plus' end as bucket,
               count(*) as n, sum(balance) as amount
        from public.business_sales
        where order_status <> 'cancelled' and balance > 0
        group by 1
      ) a
    ),

    -- Orders of the period and where they are now.
    'orders', (
      select jsonb_build_object(
        'total', count(*),
        'cancelled', count(*) filter (where order_status = 'cancelled'),
        'delivered', count(*) filter (where order_status = 'delivered'),
        'open', count(*) filter (where order_status not in ('delivered', 'cancelled'))
      )
      from public.business_sales where sold_at >= v_start and sold_at < v_end
    )
  );
end;
$$;

revoke execute on function public.business_analytics(date, date, text) from public, anon;
grant execute on function public.business_analytics(date, date, text) to authenticated;
