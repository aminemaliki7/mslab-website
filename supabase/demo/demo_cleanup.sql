-- ═══════════════════════════════════════════════════════════════════════════════
-- MSLAB — remove the DEMO workflow (mslab-dev). Run as the database owner (SQL editor / MCP).
-- Deletes only rows created by supabase/demo/demo_seed.sql (all marked "[DEMO]"), reopens the
-- demo's closed day and rewinds the sale number counter when no real sale used it after.
-- The audit log keeps its history of the demo on purpose (it is insert-only).
-- ═══════════════════════════════════════════════════════════════════════════════

do $cleanup$
declare
  v_customers uuid[];
  v_products uuid[];
  v_sales uuid[];
  v_expenses uuid[];
  v_tasks uuid[];
  v_requests uuid[];
  v_inquiries uuid[];
  v_reports uuid[];
  v_activities uuid[];
  v_year integer := extract(year from (now() at time zone 'Africa/Casablanca'))::integer;
  v_last bigint;
begin
  select coalesce(array_agg(id), '{}') into v_customers from public.business_customers where name like '[DEMO]%';
  select coalesce(array_agg(id), '{}') into v_products from public.business_products where name like '[DEMO]%';
  select coalesce(array_agg(id), '{}') into v_sales from public.business_sales where notes like '[DEMO]%';
  select coalesce(array_agg(id), '{}') into v_expenses from public.business_expenses where label like '[DEMO]%';
  select coalesce(array_agg(id), '{}') into v_tasks from public.business_tasks where title like '[DEMO]%';
  select coalesce(array_agg(id), '{}') into v_requests from public.quotation_requests where full_name like '[DEMO]%';
  select coalesce(array_agg(id), '{}') into v_inquiries from public.inquiries where full_name like '[DEMO]%';
  select coalesce(array_agg(id), '{}') into v_reports from public.business_daily_reports where observations like '[DEMO]%';
  select coalesce(array_agg(id), '{}') into v_activities from public.business_activities where title like '[DEMO]%';

  delete from public.notifications
  where entity_id = any (v_customers || v_products || v_sales || v_expenses || v_tasks || v_requests || v_inquiries || v_reports || v_activities);

  -- The demo's closed day goes first: while its report exists the closed-day lock refuses any
  -- change dated that day (even the "set null" of a deleted sale on a journal entry).
  delete from public.business_report_comments where report_id = any (v_reports);
  delete from public.business_report_corrections where report_id = any (v_reports);
  delete from public.business_daily_reports where id = any (v_reports);

  delete from public.business_task_comments where task_id = any (v_tasks);
  delete from public.business_tasks where id = any (v_tasks);

  delete from public.business_activity_comments where activity_id = any (v_activities);
  delete from public.business_attachments where entity_id = any (v_expenses || v_activities);
  delete from public.business_activities where id = any (v_activities);

  delete from public.business_payments where sale_id = any (v_sales);
  delete from public.business_sale_events where sale_id = any (v_sales);
  delete from public.inventory_movements where product_id = any (v_products);
  delete from public.business_sale_items where sale_id = any (v_sales);
  delete from public.business_sales where id = any (v_sales);

  delete from public.business_expense_items where expense_id = any (v_expenses);
  delete from public.business_expenses where id = any (v_expenses);

  delete from public.business_products where id = any (v_products);
  delete from public.business_categories where name like '[DEMO]%';
  delete from public.business_suppliers where name like '[DEMO]%';

  delete from public.quotation_requests where id = any (v_requests);
  delete from public.inquiries where id = any (v_inquiries);
  delete from public.business_customer_notes where customer_id = any (v_customers);
  delete from public.business_customers where id = any (v_customers);

  -- Sale numbers stay gapless: rewind to the highest number still used this year.
  select max(substring(number from '(\d+)$')::bigint) into v_last
  from public.business_sales where number like '%-' || v_year || '-%';
  if v_last is null then
    delete from public.document_counters where doc_type = 'sale' and period = v_year;
  else
    update public.document_counters set last_value = v_last where doc_type = 'sale' and period = v_year;
  end if;

  raise notice 'DEMO removed: % sales, % customers, % items, % expenses, % report(s).',
    cardinality(v_sales), cardinality(v_customers), cardinality(v_products), cardinality(v_expenses), cardinality(v_reports);
end;
$cleanup$;
