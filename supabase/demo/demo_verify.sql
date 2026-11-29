-- ═══════════════════════════════════════════════════════════════════════════════
-- MSLAB — check the DEMO workflow (read-only). Run after demo_seed.sql; compare with the
-- "Expected" column of docs/DEMO_WORKFLOW.md. Changes nothing.
-- ═══════════════════════════════════════════════════════════════════════════════
with s as (select * from public.business_sales where notes like '[DEMO]%'),
r as (select * from public.quotation_requests where full_name like '[DEMO]%'),
today as (select (now() at time zone 'Africa/Casablanca')::date d)
select jsonb_pretty(jsonb_build_object(
  'sales', (select jsonb_agg(jsonb_build_object('number', number, 'status', order_status, 'total', total, 'paid', amount_paid,
             'balance', balance, 'payment', payment_status, 'assigned', assigned_to is not null, 'delivery_due', delivery_due) order by sold_at) from s),
  'request', (select jsonb_build_object('reference', reference, 'status', status, 'linked_customer', customer_id is not null,
             'tracking_history', (select jsonb_agg(status order by created_at) from public.quotation_status_events e where e.quotation_request_id = r.id)) from r),
  'stock', (select jsonb_agg(jsonb_build_object('sku', sku, 'on_hand', quantity_on_hand, 'min', min_stock) order by sku)
            from public.business_products where name like '[DEMO]%'),
  'movements', (select jsonb_agg(jsonb_build_object('type', m.movement_type, 'qty', m.quantity, 'after', m.quantity_after) order by m.created_at)
                from public.inventory_movements m join public.business_products p on p.id = m.product_id where p.name like '[DEMO]%'),
  'order_history', (select jsonb_agg(coalesce(to_status::text, event_type) || coalesce(' — ' || left(note, 45), '') order by created_at)
                    from public.business_sale_events where sale_id = (select id from s where total = 13600)),
  'closed_report', (select jsonb_build_object('date', report_date, 'revenue', summary->>'revenue', 'collected', summary->>'collected',
                    'operating', summary->>'expenses_operating', 'stock_purchase', summary->>'expenses_stock', 'result', summary->>'operating_result')
                    from public.business_daily_reports where observations like '[DEMO]%'),
  'today_summary', (select jsonb_build_object('sales', x->'sales_count', 'revenue', x->>'revenue', 'collected', x->>'collected',
                    'owed_total', x->>'receivable_total', 'open_orders', x->'orders_open', 'low_stock', x->'low_stock', 'tasks_open', x->'tasks_open')
                    from (select private.business_summary(d, d) x from today) q)
)) as demo;
