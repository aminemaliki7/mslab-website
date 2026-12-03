-- ═══════════════════════════════════════════════════════════════════════════════
-- Reopen a closed business day while it is still running (owner request 2026-11-29)
--
-- Closing a day freezes its report and locks the day (no sale, payment, stock movement, expense
-- or journal entry dated that day). Until now only an administrator's correction could change
-- that. The Gérant may now reopen the day *on the same day* (Morocco date), e.g. a late customer:
--
--  1. Report status 'reopened': the report row is KEPT (comments, corrections and linked tasks
--     stay attached); the day simply stops counting as closed.
--  2. business_day_closed() ignores reopened reports → the closed-day lock lifts by itself.
--  3. business_reopen_day(date): business.day.close, today only, logged in the report's history,
--     the "day closed" notifications still unread are cleared (they no longer hold).
--  4. business_close_day(): closing a reopened day updates the same report (figures and timeline
--     recomputed, notes replaced, version + 1, history row) and notifies again.
--
-- Past days are unchanged: only business_correct_report (business.reports.correct) edits them.
-- Additive: one enum value, one new function, two functions redefined. Apply only with the
-- owner's explicit approval.
-- ═══════════════════════════════════════════════════════════════════════════════

-- The new value is not used as an enum literal in this transaction: SQL bodies compare
-- status::text, PL/pgSQL bodies are only resolved when they run.
alter type public.business_report_status add value if not exists 'reopened';

create or replace function private.business_day_closed(p_date date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.business_daily_reports where report_date = p_date and status::text <> 'reopened');
$$;
revoke execute on function private.business_day_closed(date) from public, anon, authenticated;

create or replace function public.business_reopen_day(p_date date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_report public.business_daily_reports;
begin
  if not private.can('business.day.close') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- Only while the day is still running (Morocco time); past days go through a correction.
  if p_date is distinct from (now() at time zone 'Africa/Casablanca')::date then
    raise exception 'day_ended' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('business_close_day:' || p_date::text));
  select * into v_report from public.business_daily_reports where report_date = p_date for update;
  if not found or v_report.status::text = 'reopened' then
    raise exception 'not_closed' using errcode = 'P0001';
  end if;
  update public.business_daily_reports set status = 'reopened', updated_at = now() where id = v_report.id;
  insert into public.business_report_corrections (report_id, version, reason, previous, next, corrected_by)
  values (v_report.id, v_report.version, 'Journée rouverte', jsonb_build_object('status', v_report.status), jsonb_build_object('status', 'reopened'), (select auth.uid()));
  -- "Day closed" notices that nobody read yet no longer hold.
  update public.notifications set read_at = now()
  where entity_type = 'daily_report' and entity_id = v_report.id and read_at is null;
  return v_report.id;
end;
$$;

create or replace function public.business_close_day(
  p_date date,
  p_observations text default null,
  p_problems text default null,
  p_decisions text default null,
  p_priorities text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_report public.business_daily_reports;
  v_next jsonb;
begin
  if not private.can('business.day.close') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_date is null or p_date > (now() at time zone 'Africa/Casablanca')::date then
    raise exception 'future_date' using errcode = '22023';
  end if;
  -- Serialise closings of the same day (unique index is the final guard).
  perform pg_advisory_xact_lock(hashtext('business_close_day:' || p_date::text));
  if private.business_day_closed(p_date) then
    raise exception 'already_closed' using errcode = 'P0001';
  end if;

  select * into v_report from public.business_daily_reports where report_date = p_date for update;
  if found then
    -- A reopened day: close it again on the same report, keeping its history.
    v_next := jsonb_build_object(
      'observations', nullif(btrim(coalesce(p_observations, '')), ''), 'problems', nullif(btrim(coalesce(p_problems, '')), ''),
      'decisions', nullif(btrim(coalesce(p_decisions, '')), ''), 'priorities', nullif(btrim(coalesce(p_priorities, '')), ''),
      'summary', private.business_summary(p_date, p_date), 'timeline', private.business_day_timeline(p_date));
    update public.business_daily_reports
    set status = 'closed', version = version + 1, summary = v_next -> 'summary', timeline = v_next -> 'timeline',
        observations = v_next ->> 'observations', problems = v_next ->> 'problems',
        decisions = v_next ->> 'decisions', priorities = v_next ->> 'priorities',
        closed_by = (select auth.uid()), closed_at = now(), updated_at = now()
    where id = v_report.id;
    insert into public.business_report_corrections (report_id, version, reason, previous, next, corrected_by)
    values (v_report.id, v_report.version + 1, 'Nouvelle clôture après réouverture',
      jsonb_build_object('observations', v_report.observations, 'problems', v_report.problems, 'decisions', v_report.decisions,
                         'priorities', v_report.priorities, 'summary', v_report.summary, 'timeline', v_report.timeline),
      v_next, (select auth.uid()));
    perform private.business_notify('report.closed', 'daily_report', v_report.id, p_date::text, 'business.read', (select auth.uid()));
    return v_report.id;
  end if;

  insert into public.business_daily_reports (report_date, summary, timeline, observations, problems, decisions, priorities, closed_by)
  values (
    p_date, private.business_summary(p_date, p_date), private.business_day_timeline(p_date),
    nullif(btrim(coalesce(p_observations, '')), ''), nullif(btrim(coalesce(p_problems, '')), ''),
    nullif(btrim(coalesce(p_decisions, '')), ''), nullif(btrim(coalesce(p_priorities, '')), ''),
    (select auth.uid())
  ) returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.business_reopen_day(date) from public, anon;
grant execute on function public.business_reopen_day(date) to authenticated;
