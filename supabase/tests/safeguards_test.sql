-- Launch safeguards: one run per chat, family bookings, leave over bookings, reminders in the chat, drafts, audit channel.
\set ON_ERROR_STOP on
set client_min_messages = notice;
set timezone = 'UTC';

create or replace function pg_temp.act_as(p_email text) returns void language plpgsql as $$
begin
  reset role;
  if p_email is null then
    perform set_config('request.jwt.claims', '', false);
    execute 'set role anon';
  else
    perform set_config('request.jwt.claims',
      json_build_object('sub', (select id from auth.users where email = p_email), 'email', p_email)::text, false);
    execute 'set role authenticated';
  end if;
end $$;

create or replace function pg_temp.expect_fail(p_label text, p_sql text) returns void language plpgsql as $$
declare n bigint;
begin
  execute p_sql;
  get diagnostics n = row_count;
  if n = 0 and p_sql ~* '^\s*(update|delete)' then raise notice 'ok (0 rows): %', p_label; return; end if;
  raise exception 'SECURITY FAIL: % — statement succeeded: %', p_label, p_sql;
exception
  when raise_exception then
    if sqlerrm like 'SECURITY FAIL%' then raise; end if;
    raise notice 'ok (blocked): % [%]', p_label, sqlerrm;
  when others then raise notice 'ok (blocked): % [%]', p_label, sqlerrm;
end $$;

create or replace function pg_temp.expect_eq(p_label text, p_sql text, p_expected text) returns void language plpgsql as $$
declare got text;
begin
  execute p_sql into got;
  if got is distinct from p_expected then raise exception 'FAIL: % — expected %, got %', p_label, p_expected, got; end if;
  raise notice 'ok: % = %', p_label, got;
end $$;

grant execute on all functions in schema pg_temp to anon, authenticated;

-- ─── Fixtures ───────────────────────────────────────────────────────────────
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@a.sa'),
  ('00000000-0000-0000-0000-0000000000a2', 'reception@a.sa'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner@b.sa');
insert into public.clinics (id, name, city, clinic_type, status) values
  ('c000000a-0000-0000-0000-000000000000', 'Clinic A', 'Jeddah', 'general', 'active'),
  ('c000000b-0000-0000-0000-000000000000', 'Clinic B', 'Riyadh', 'general', 'active');
insert into public.clinic_members values
  ('c000000a-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a1', 'owner', now()),
  ('c000000a-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a2', 'reception', now()),
  ('c000000b-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000b1', 'owner', now());
update public.clinic_sites set slug = 'clinic-a', published = true, slot_minutes = 30, min_notice_minutes = 0
  where clinic_id = 'c000000a-0000-0000-0000-000000000000';
update public.clinic_sites set slug = 'clinic-b', published = true, slot_minutes = 30, min_notice_minutes = 0
  where clinic_id = 'c000000b-0000-0000-0000-000000000000';

-- Each clinic: one branch, one 30-minute service, one doctor working 09:00–12:00 in 3 days.
create temp table d as select ((now() at time zone 'Asia/Riyadh')::date + 3) as day;
grant select on d to anon, authenticated;
insert into public.branches (id, clinic_id, name) values
  ('b000000a-0000-0000-0000-000000000000', 'c000000a-0000-0000-0000-000000000000', 'A main'),
  ('b000000b-0000-0000-0000-000000000000', 'c000000b-0000-0000-0000-000000000000', 'B main');
insert into public.services (id, clinic_id, name, duration_minutes) values
  ('5000000a-0000-0000-0000-000000000000', 'c000000a-0000-0000-0000-000000000000', 'Cleaning A', 30),
  ('5000000b-0000-0000-0000-000000000000', 'c000000b-0000-0000-0000-000000000000', 'Cleaning B', 30);
insert into public.doctors (id, clinic_id, full_name) values
  ('d000000a-0000-0000-0000-000000000000', 'c000000a-0000-0000-0000-000000000000', 'Dr A'),
  ('d000000b-0000-0000-0000-000000000000', 'c000000b-0000-0000-0000-000000000000', 'Dr B');
insert into public.doctor_services values
  ('c000000a-0000-0000-0000-000000000000', 'd000000a-0000-0000-0000-000000000000', '5000000a-0000-0000-0000-000000000000'),
  ('c000000b-0000-0000-0000-000000000000', 'd000000b-0000-0000-0000-000000000000', '5000000b-0000-0000-0000-000000000000');
insert into public.working_hours (clinic_id, doctor_id, branch_id, weekday, start_time, end_time)
select c, doc, br, extract(dow from (select day from d)), '09:00', '12:00'
from (values ('c000000a-0000-0000-0000-000000000000'::uuid, 'd000000a-0000-0000-0000-000000000000'::uuid, 'b000000a-0000-0000-0000-000000000000'::uuid),
             ('c000000b-0000-0000-0000-000000000000', 'd000000b-0000-0000-0000-000000000000', 'b000000b-0000-0000-0000-000000000000')) v(c, doc, br);


update public.clinic_sites set whatsapp_phone_number_id = '111111', ai_agent_enabled = true, reschedule_cutoff_hours = 96, agent_mode = 'auto'
  where clinic_id = 'c000000a-0000-0000-0000-000000000000';
insert into public.clinic_api_keys (clinic_id, name, prefix, key_hash)
  values ('c000000a-0000-0000-0000-000000000000', 'n8n', 'ck_test', 'hash-a');

create temp table t as select (((select day from d) + time '09:00') at time zone 'Asia/Riyadh') as s9;
grant select on t to anon, authenticated;

-- ─── Defaults ───────────────────────────────────────────────────────────────
insert into public.clinics (id, name, city, clinic_type, status) values
  ('c000000c-0000-0000-0000-000000000000', 'Clinic C', 'Dammam', 'general', 'active');
select pg_temp.expect_eq('new clinics start in shadow mode',
  $$select agent_mode from public.clinic_sites where clinic_id = 'c000000c-0000-0000-0000-000000000000'$$, 'shadow');
select pg_temp.expect_fail('alert phone must be a Saudi mobile',
  $$update public.clinic_sites set alert_phone = '12345' where clinic_id = 'c000000a-0000-0000-0000-000000000000'$$);

-- ─── 2. Family booking on one phone ─────────────────────────────────────────
select pg_temp.expect_eq('mother books for herself: no attendee',
  $$select coalesce(public.agent_book('c000000a-0000-0000-0000-000000000000', '0551111111', 'Nora Saleh',
      '5000000a-0000-0000-0000-000000000000', 'd000000a-0000-0000-0000-000000000000', 'b000000a-0000-0000-0000-000000000000',
      (select s9 from t)) ->> 'attendee_name', 'none')$$, 'none');
select pg_temp.expect_eq('mother books for her son: attendee kept',
  $$select public.agent_book('c000000a-0000-0000-0000-000000000000', '0551111111', 'Fahad  Saleh',
      '5000000a-0000-0000-0000-000000000000', 'd000000a-0000-0000-0000-000000000000', 'b000000a-0000-0000-0000-000000000000',
      (select s9 + interval '30 minutes' from t)) ->> 'attendee_name'$$, 'Fahad Saleh');
select pg_temp.expect_eq('same name in other spacing/case is not an attendee',
  $$select coalesce(public.agent_book('c000000a-0000-0000-0000-000000000000', '0551111111', ' nora   saleh ',
      '5000000a-0000-0000-0000-000000000000', 'd000000a-0000-0000-0000-000000000000', 'b000000a-0000-0000-0000-000000000000',
      (select s9 + interval '60 minutes' from t)) ->> 'attendee_name', 'none')$$, 'none');
select pg_temp.expect_eq('one patient record (the contact) for the phone',
  $$select count(*) from public.patients where clinic_id = 'c000000a-0000-0000-0000-000000000000'$$, '1');
select pg_temp.expect_eq('appointment view shows the attendee',
  $$select string_agg(coalesce(public.appointment_view(id) ->> 'attendee_name', '-'), ',' order by starts_at)
    from public.appointments where clinic_id = 'c000000a-0000-0000-0000-000000000000'$$, '-,Fahad Saleh,-');
select pg_temp.expect_eq('agent bookings are audited on the whatsapp_ai channel',
  $$select count(*) from public.audit_log where action = 'appointments.insert' and channel = 'whatsapp_ai'$$, '3');

-- ─── 3. Leave over existing bookings ────────────────────────────────────────
insert into public.time_off (clinic_id, doctor_id, starts_at, ends_at)
  select 'c000000a-0000-0000-0000-000000000000', 'd000000a-0000-0000-0000-000000000000', s9, s9 + interval '45 minutes' from t;
select pg_temp.expect_eq('leave flags the two covered bookings',
  $$select count(*) from public.appointments where displaced_at is not null$$, '2');
select pg_temp.expect_eq('displaced bookings come as reschedule notices, not reminders',
  $$select string_agg(x ->> 'kind', ',') from jsonb_array_elements(public.api_due_reminders('hash-a')) x$$, 'reschedule,reschedule');
select pg_temp.expect_eq('displaced booking can be changed inside the cutoff',
  $$select public.appointment_view(id) ->> 'can_change' from public.appointments where displaced_at is not null order by starts_at limit 1$$, 'true');
select pg_temp.expect_eq('undisplaced booking still respects the cutoff',
  $$select public.appointment_view(id) ->> 'can_change' from public.appointments where displaced_at is null and status = 'confirmed' limit 1$$, 'false');

select public.api_mark_reminded('hash-a', id) from public.appointments where displaced_at is not null;
select pg_temp.expect_eq('notices are sent once',
  $$select jsonb_array_length(public.api_due_reminders('hash-a'))$$, '0');
select pg_temp.expect_eq('notices are written into the patient chat',
  $$select count(*) from public.conversation_messages m join public.conversations c on c.id = m.conversation_id
    where c.patient_phone = '+966551111111' and m.role = 'agent' and m.body like '[رسالة إعادة جدولة%'$$, '2');

-- The patient moves one displaced booking (within the cutoff) through the assistant.
select public.agent_reschedule('c000000a-0000-0000-0000-000000000000', '0551111111',
  (select id from public.appointments where displaced_at is not null order by starts_at limit 1),
  (select s9 + interval '90 minutes' from t));
select pg_temp.expect_eq('rescheduling resolves the flag',
  $$select count(*) from public.appointments where displaced_at is not null$$, '1');
select pg_temp.expect_eq('reschedule is audited on the whatsapp_ai channel',
  $$select channel from public.audit_log where action = 'appointments.update'
      and details -> 'old' ->> 'starts_at' <> details -> 'new' ->> 'starts_at' order by id desc limit 1$$, 'whatsapp_ai');
delete from public.time_off;
select pg_temp.expect_eq('removing the leave clears the remaining flag',
  $$select count(*) from public.appointments where displaced_at is not null$$, '0');

-- ─── 4. Reminders in the chat ───────────────────────────────────────────────
select public.api_mark_reminded('hash-a', (select id from public.appointments where status = 'confirmed' order by starts_at desc limit 1));
select pg_temp.expect_eq('reminder marked as sent',
  $$select count(*) from public.appointments where reminder_sent_at is not null$$, '1');
select pg_temp.expect_eq('reminders are written into the patient chat',
  $$select count(*) > 0 from public.conversation_messages where body like '[تذكير أُرسل]%'$$, 'true');

-- ─── 1. One run per conversation ────────────────────────────────────────────
select public.agent_inbound('111111', '0553333333', 'Ali', 'w.1', 'أبي موعد');
select public.agent_inbound('111111', '0553333333', 'Ali', 'w.2', 'بكرة');
create temp table conv as select id from public.conversations where patient_phone = '+966553333333';
grant select on conv to anon, authenticated;
select pg_temp.expect_eq('an older message does not claim the chat',
  $$select coalesce(public.agent_claim((select id from conv), 'w.1')::text, 'null')$$, 'null');
select pg_temp.expect_eq('the newest message claims it',
  $$select public.agent_claim((select id from conv), 'w.2') is not null$$, 'true');
select public.agent_inbound('111111', '0553333333', 'Ali', 'w.3', 'العصر');
select pg_temp.expect_eq('a message during a run does not start a second run',
  $$select coalesce(public.agent_claim((select id from conv), 'w.3')::text, 'null')$$, 'null');
select pg_temp.expect_eq('the running request picks it up before finishing',
  $$select public.agent_release((select id from conv), (select agent_seen_id from public.conversations where id = (select id from conv))) =
           (select max(id) from public.conversation_messages where wa_message_id = 'w.3')$$, 'true');
select pg_temp.expect_eq('then releases the chat',
  $$select coalesce(public.agent_release((select id from conv), (select max(id) from public.conversation_messages where wa_message_id = 'w.3'))::text, 'null')$$, 'null');
select pg_temp.expect_eq('lease is cleared',
  $$select agent_lease_until is null from public.conversations where id = (select id from conv)$$, 'true');
select public.agent_inbound('111111', '0553333333', 'Ali', 'w.4', 'وين الرد؟');
select pg_temp.expect_eq('giving up flags the waiting message for staff',
  $$select coalesce(public.agent_release((select id from conv), 0, true)::text, 'null')$$, 'null');
select pg_temp.expect_eq('waiting message is flagged',
  $$select needs_attention from public.conversations where id = (select id from conv)$$, 'true');

-- ─── 5. Drafts ──────────────────────────────────────────────────────────────
select public.agent_draft((select id from conv), 'موعدك الأحد ٤م؟', '[{"name":"book_appointment","input":{}}]');
select pg_temp.expect_eq('draft is stored for the front desk',
  $$select (draft ->> 'body') || '/' || jsonb_array_length(draft -> 'actions') from public.conversations where id = (select id from conv)$$, 'موعدك الأحد ٤م؟/1');
select pg_temp.act_as('reception@a.sa');
select pg_temp.expect_eq('reception sees the draft',
  $$select count(*) from public.conversations where draft is not null$$, '1');
update public.conversations set draft = null where id = (select id from conv);
select pg_temp.expect_eq('reception can discard it',
  $$select count(*) from public.conversations where draft is not null$$, '0');
select pg_temp.act_as('owner@b.sa');
select pg_temp.expect_eq('other clinics see nothing',
  $$select count(*) from public.conversations$$, '0');
select pg_temp.expect_fail('clinic users cannot claim chats', $$select public.agent_claim(gen_random_uuid(), 'x')$$);
select pg_temp.expect_fail('clinic users cannot write drafts', $$select public.agent_draft(gen_random_uuid(), 'x', '[]')$$);
reset role;

-- Dashboard changes are audited as dashboard.
select pg_temp.act_as('owner@a.sa');
update public.appointments set notes = 'front desk note' where id = (select id from public.appointments order by starts_at limit 1);
reset role;
select pg_temp.expect_eq('dashboard edits are audited on the dashboard channel',
  $$select channel from public.audit_log where action = 'appointments.update' order by id desc limit 1$$, 'dashboard');

select 'ALL SAFEGUARD TESTS PASSED';
