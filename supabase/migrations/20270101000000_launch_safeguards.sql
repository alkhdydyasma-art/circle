-- Launch safeguards from the first-clinic launch plan (docs/audit/2027-01-01-launch-plan-gap-analysis.md).
-- Re-runnable. Adds, without removing anything:
--   1. One assistant run per conversation at a time (bursts of messages get ONE reply).
--   2. Booking for someone else on the same phone (child, spouse): the attendee's name is kept.
--   3. Doctor / clinic leave over existing bookings: affected appointments are flagged, the clinic
--      sees them, patients get a reschedule message, and they may reschedule past the cutoff.
--   4. Reminders and reschedule notices are written into the WhatsApp conversation, so a reply
--      like «تمام» reaches the assistant with its context.
--   5. Shadow mode: the assistant drafts, the front desk approves before anything is sent or booked.
--   6. A clinic alert phone for WhatsApp alerts on hand-offs, emergencies and drafts.
--   7. Audit trail records the channel of every change.

-- ─── Columns ────────────────────────────────────────────────────────────────
alter table public.conversations add column if not exists agent_lease_until timestamptz;
alter table public.conversations add column if not exists agent_seen_id bigint;
-- Shadow mode: { body, actions: [{ name, input }], at }
alter table public.conversations add column if not exists draft jsonb;

alter table public.appointments add column if not exists attendee_name text;
alter table public.appointments add column if not exists displaced_at timestamptz;
alter table public.appointments add column if not exists displaced_notified_at timestamptz;
do $$ begin
  alter table public.appointments add constraint appointments_attendee_name_len
    check (attendee_name is null or char_length(attendee_name) between 2 and 120);
exception when duplicate_object then null; end $$;
create index if not exists appointments_displaced_idx on public.appointments (clinic_id) where displaced_at is not null;

-- Existing clinics keep answering automatically; clinics created from now on start in shadow mode.
alter table public.clinic_sites add column if not exists agent_mode text not null default 'auto';
alter table public.clinic_sites alter column agent_mode set default 'shadow';
alter table public.clinic_sites add column if not exists alert_phone text;
do $$ begin
  alter table public.clinic_sites add constraint clinic_sites_agent_mode_check check (agent_mode in ('auto', 'shadow'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.clinic_sites add constraint clinic_sites_alert_phone_check check (alert_phone is null or alert_phone ~ '^\+9665[0-9]{8}$');
exception when duplicate_object then null; end $$;

alter table public.audit_log add column if not exists channel text;

-- Front desk may clear a draft (discard); everything else on drafts goes through the server.
grant update (draft) on public.conversations to authenticated;

-- ─── 7. Audit channel ───────────────────────────────────────────────────────
-- dashboard = a signed-in user; otherwise the entry point sets circle.channel for the transaction
-- (whatsapp_ai, website, patient_link, api); anything else is system (triggers, jobs).
create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  rec jsonb := to_jsonb(coalesce(new, old)) - 'token_hash' - 'key_hash' - 'manage_token_hash';
begin
  insert into public.audit_log (clinic_id, actor, action, details, channel)
  values (
    coalesce((rec ->> 'clinic_id')::uuid, (rec ->> 'id')::uuid),
    auth.uid(),
    tg_table_name || '.' || lower(tg_op),
    case when tg_op = 'UPDATE'
      then jsonb_build_object('old', to_jsonb(old) - 'token_hash' - 'key_hash' - 'manage_token_hash', 'new', rec)
      else rec end,
    case when auth.uid() is not null then 'dashboard'
         else coalesce(nullif(current_setting('circle.channel', true), ''), 'system') end
  );
  return coalesce(new, old);
end $$;

create or replace function public.set_channel(p text)
returns void language sql volatile security definer set search_path = '' as $$
  select set_config('circle.channel', p, true);
$$;

-- ─── 2 + 7. Booking core: attendee name and channel ─────────────────────────
-- One phone can book for several people (a mother for her child). The patient record stays the
-- phone's owner (the contact); a different name is kept on the appointment as the attendee.
create or replace function public.book_core(
  p_clinic uuid, p_service uuid, p_doctor uuid, p_branch uuid, p_starts_at timestamptz,
  p_full_name text, p_phone text, p_notes text, p_source text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := public.normalize_sa_mobile(p_phone);
  v_name text := btrim(regexp_replace(coalesce(p_full_name, ''), '\s+', ' ', 'g'));
  v_tz text;
  v_len interval;
  v_patient uuid;
  v_owner text;
  v_attendee text;
  v_appt uuid;
begin
  if v_phone is null then raise exception 'invalid_phone' using errcode = '22023'; end if;
  if char_length(v_name) not between 2 and 120 then raise exception 'invalid_name' using errcode = '22023'; end if;
  if char_length(coalesce(p_notes, '')) > 500 then raise exception 'invalid_notes' using errcode = '22023'; end if;
  perform public.set_channel(case when p_source = 'ai_agent' then 'whatsapp_ai' else p_source end);

  select timezone into v_tz from public.clinic_sites where clinic_id = p_clinic;
  if not exists (
    select 1 from public.clinic_slots(p_clinic, p_service, (p_starts_at at time zone v_tz)::date, p_doctor, p_branch) s
    where s.starts_at = p_starts_at and s.doctor_id = p_doctor and s.branch_id = p_branch
  ) then
    raise exception 'slot_unavailable' using errcode = 'P0001';
  end if;

  select make_interval(mins => duration_minutes) into v_len from public.services where id = p_service;

  insert into public.patients (clinic_id, full_name, phone, source)
  values (p_clinic, v_name, v_phone, p_source)
  on conflict (clinic_id, phone) do nothing;
  select id, full_name into v_patient, v_owner from public.patients where clinic_id = p_clinic and phone = v_phone;
  if lower(btrim(regexp_replace(v_owner, '\s+', ' ', 'g'))) <> lower(v_name) then
    v_attendee := v_name;
  end if;

  -- Family members share the phone, so the cap is per attendee (the contact counts as one).
  if (select count(*) from public.appointments
      where patient_id = v_patient and source = p_source
        and coalesce(attendee_name, '') = coalesce(v_attendee, '')
        and status in ('pending', 'confirmed') and starts_at > now()) >= 3 then
    raise exception 'too_many_bookings' using errcode = 'P0001';
  end if;

  begin
    insert into public.appointments
      (clinic_id, branch_id, doctor_id, service_id, patient_id, starts_at, ends_at, source, notes, attendee_name)
    values
      (p_clinic, p_branch, p_doctor, p_service, v_patient, p_starts_at, p_starts_at + v_len, p_source,
       nullif(btrim(p_notes), ''), v_attendee)
    returning id into v_appt;
  exception when exclusion_violation then
    raise exception 'slot_unavailable' using errcode = 'P0001';
  end;

  return jsonb_build_object(
    'id', v_appt,
    'starts_at', p_starts_at,
    'service', (select name from public.services where id = p_service),
    'doctor', (select full_name from public.doctors where id = p_doctor),
    'branch', (select name from public.branches where id = p_branch),
    'status', (select status from public.appointments where id = v_appt),
    'attendee_name', v_attendee,
    'manage_token', public.new_manage_token(v_appt)
  );
end $$;

-- ─── 3. Reschedule: appointments displaced by leave may move past the cutoff ─
create or replace function public.reschedule_core(
  p_appt uuid, p_starts_at timestamptz, p_doctor uuid, p_branch uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  a public.appointments;
  v_site public.clinic_sites;
  v_doctor uuid;
  v_branch uuid;
begin
  select * into a from public.appointments where id = p_appt for update;
  select * into v_site from public.clinic_sites where clinic_id = a.clinic_id;
  if a.status not in ('pending', 'confirmed') or a.starts_at <= now()
     or (a.displaced_at is null and a.starts_at - now() < make_interval(hours => v_site.reschedule_cutoff_hours)) then
    raise exception 'too_late_to_change' using errcode = 'P0001';
  end if;
  v_doctor := coalesce(p_doctor, a.doctor_id);
  v_branch := coalesce(p_branch, a.branch_id);
  if not exists (
    select 1 from public.clinic_slots(a.clinic_id, a.service_id, (p_starts_at at time zone v_site.timezone)::date, v_doctor, v_branch, a.id) s
    where s.starts_at = p_starts_at and s.doctor_id = v_doctor and s.branch_id = v_branch
  ) then
    raise exception 'slot_unavailable' using errcode = 'P0001';
  end if;
  begin
    update public.appointments set
      starts_at = p_starts_at, ends_at = p_starts_at + (a.ends_at - a.starts_at),
      doctor_id = v_doctor, branch_id = v_branch, status = 'pending', reminder_sent_at = null
    where id = a.id;
  exception when exclusion_violation then
    raise exception 'slot_unavailable' using errcode = 'P0001';
  end;
  return jsonb_build_object('id', a.id, 'starts_at', p_starts_at,
    'status', (select status from public.appointments where id = a.id));
end $$;

create or replace function public.appointment_view(p_appt uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', a.id, 'starts_at', a.starts_at, 'ends_at', a.ends_at, 'status', a.status,
    'service_id', a.service_id, 'service', sv.name,
    'doctor_id', a.doctor_id, 'doctor', d.full_name,
    'branch_id', a.branch_id, 'branch', b.name, 'branch_address', b.address, 'maps_url', b.maps_url,
    'clinic', c.name, 'slug', s.slug, 'timezone', s.timezone, 'whatsapp', s.whatsapp,
    'template', s.template, 'brand', s.brand,
    'patient_name', p.full_name, 'patient_phone', p.phone, 'attendee_name', a.attendee_name,
    'displaced', a.displaced_at is not null,
    'can_change', a.status in ('pending', 'confirmed') and a.starts_at > now()
      and (a.displaced_at is not null or a.starts_at - now() >= make_interval(hours => s.reschedule_cutoff_hours)),
    'cutoff_hours', s.reschedule_cutoff_hours
  )
  from public.appointments a
  join public.services sv on sv.id = a.service_id
  join public.doctors d on d.id = a.doctor_id
  join public.branches b on b.id = a.branch_id
  join public.patients p on p.id = a.patient_id
  join public.clinics c on c.id = a.clinic_id
  join public.clinic_sites s on s.clinic_id = a.clinic_id
  where a.id = p_appt;
$$;

-- ─── 3. Leave over existing bookings ────────────────────────────────────────
-- Recomputes the "displaced" flag of a clinic's upcoming appointments against its leave periods.
create or replace function public.refresh_displaced(p_clinic uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.appointments a set displaced_at = now(), displaced_notified_at = null
  where a.clinic_id = p_clinic and a.displaced_at is null
    and a.status in ('pending', 'confirmed') and a.starts_at > now()
    and exists (select 1 from public.time_off t
                where t.clinic_id = a.clinic_id and (t.doctor_id is null or t.doctor_id = a.doctor_id)
                  and tstzrange(t.starts_at, t.ends_at) && tstzrange(a.starts_at, a.ends_at));
  update public.appointments a set displaced_at = null, displaced_notified_at = null
  where a.clinic_id = p_clinic and a.displaced_at is not null
    and not exists (select 1 from public.time_off t
                    where t.clinic_id = a.clinic_id and (t.doctor_id is null or t.doctor_id = a.doctor_id)
                      and tstzrange(t.starts_at, t.ends_at) && tstzrange(a.starts_at, a.ends_at));
end $$;

create or replace function public.time_off_displace()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.refresh_displaced(coalesce(new.clinic_id, old.clinic_id));
  return null;
end $$;
drop trigger if exists time_off_displace on public.time_off;
create trigger time_off_displace after insert or update or delete on public.time_off
  for each row execute function public.time_off_displace();

-- Moving, cancelling or completing an appointment resolves the flag.
create or replace function public.appointment_clear_displaced()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.displaced_at is not null and (
       new.starts_at is distinct from old.starts_at or new.doctor_id is distinct from old.doctor_id
       or new.status not in ('pending', 'confirmed')) then
    new.displaced_at := null;
    new.displaced_notified_at := null;
  end if;
  return new;
end $$;
drop trigger if exists appointments_clear_displaced on public.appointments;
create trigger appointments_clear_displaced before update on public.appointments
  for each row execute function public.appointment_clear_displaced();

-- Existing leave periods that already cover bookings.
do $$
declare c uuid;
begin
  for c in select distinct clinic_id from public.time_off loop
    perform public.refresh_displaced(c);
  end loop;
end $$;

-- ─── 4. Reminders: displaced notices, no reminders for displaced visits, logged in the chat ─
create or replace function public.api_due_reminders(p_key_hash text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_clinic uuid := public.api_clinic(p_key_hash);
  v_out jsonb := '[]';
  r record;
begin
  for r in
    select a.id, case when a.displaced_at is not null then 'reschedule' else 'reminder' end as kind
    from public.appointments a join public.clinic_sites s on s.clinic_id = a.clinic_id
    where a.clinic_id = v_clinic and a.status in ('pending', 'confirmed') and a.starts_at > now()
      and (
        (a.displaced_at is not null and a.displaced_notified_at is null)
        or (a.displaced_at is null and s.reminders_enabled and a.reminder_sent_at is null
            and a.starts_at <= now() + make_interval(hours => s.reminder_hours_before))
      )
    order by a.starts_at
    limit 200
  loop
    v_out := v_out || jsonb_build_array(public.appointment_view(r.id)
      || jsonb_build_object('manage_token', public.new_manage_token(r.id), 'kind', r.kind));
  end loop;
  return v_out;
end $$;

-- Writes an outbound notice into the patient's WhatsApp conversation (creating it if needed),
-- so the assistant sees it in the history when the patient answers.
create or replace function public.log_outbound(p_clinic uuid, p_phone text, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_conv uuid;
begin
  insert into public.conversations as cv (clinic_id, patient_phone)
  values (p_clinic, p_phone)
  on conflict (clinic_id, patient_phone) do update set last_message_at = now()
  returning id into v_conv;
  insert into public.conversation_messages (conversation_id, clinic_id, role, body)
  values (v_conv, p_clinic, 'agent', left(p_body, 4096));
end $$;

create or replace function public.api_mark_reminded(p_key_hash text, p_appt uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_clinic uuid := public.api_clinic(p_key_hash);
  a record;
  v_when text;
begin
  select ap.id, ap.starts_at, ap.displaced_at, ap.attendee_name, p.phone, s.timezone, c.name as clinic
    into a
  from public.appointments ap
  join public.patients p on p.id = ap.patient_id
  join public.clinic_sites s on s.clinic_id = ap.clinic_id
  join public.clinics c on c.id = ap.clinic_id
  where ap.id = p_appt and ap.clinic_id = v_clinic;
  if a.id is null then raise exception 'appointment_not_found' using errcode = 'P0002'; end if;

  v_when := to_char(a.starts_at at time zone a.timezone, 'YYYY-MM-DD HH24:MI');
  if a.displaced_at is not null then
    update public.appointments set displaced_notified_at = now() where id = p_appt;
    perform public.log_outbound(v_clinic, a.phone,
      '[رسالة إعادة جدولة أُرسلت] نعتذر، الموعد ' || coalesce('الخاص بـ ' || a.attendee_name || ' ', '') ||
      'في ' || a.clinic || ' بتاريخ ' || v_when || ' تأثر بتغيير في جدول العيادة. نساعدك تختار وقتاً جديداً.');
  else
    update public.appointments set reminder_sent_at = now() where id = p_appt;
    perform public.log_outbound(v_clinic, a.phone,
      '[تذكير أُرسل] تذكير بموعد ' || coalesce(a.attendee_name || ' ', '') || 'في ' || a.clinic ||
      ' بتاريخ ' || v_when || '. ردّ «أؤكد» لتأكيد الحضور أو «أبغى أغيّر» لتغيير الموعد.');
  end if;
end $$;

-- ─── 7. Channel for the WhatsApp assistant and the patient self-service link ─
create or replace function public.agent_owned(p_clinic uuid, p_phone text, p_appt uuid)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public.set_channel('whatsapp_ai');
  if not exists (
    select 1 from public.appointments a join public.patients p on p.id = a.patient_id
    where a.id = p_appt and a.clinic_id = p_clinic and p.phone = public.normalize_sa_mobile(p_phone)
  ) then
    raise exception 'appointment_not_found' using errcode = 'P0002';
  end if;
  return p_appt;
end $$;

create or replace function public.manage_appt_id(p_token_hash text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v uuid;
begin
  perform public.set_channel('patient_link');
  select id into v from public.appointments where manage_token_hash = p_token_hash;
  if v is null then raise exception 'appointment_not_found' using errcode = 'P0002'; end if;
  return v;
end $$;

create or replace function public.api_clinic(p_key_hash text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_clinic uuid;
begin
  perform public.set_channel('api');
  update public.clinic_api_keys k set last_used_at = now()
  from public.clinics c
  where k.key_hash = p_key_hash and k.revoked_at is null and c.id = k.clinic_id and c.status = 'active'
  returning k.clinic_id into v_clinic;
  if v_clinic is null then raise exception 'invalid_api_key' using errcode = '28000'; end if;
  return v_clinic;
end $$;

-- ─── 1. One assistant run per conversation ──────────────────────────────────
-- Claims the conversation for the request that carries the newest patient message. Returns the
-- id of the newest patient message it will answer, or null when another run covers it (a newer
-- message's request, or the run already in progress, which checks again before it finishes).
create or replace function public.agent_claim(p_conversation uuid, p_wa_message_id text)
returns bigint language plpgsql volatile security definer set search_path = '' as $$
declare
  v_conv public.conversations;
  v_mine bigint;
  v_latest bigint;
begin
  select * into v_conv from public.conversations where id = p_conversation for update;
  select id into v_mine from public.conversation_messages where wa_message_id = p_wa_message_id;
  select max(id) into v_latest from public.conversation_messages where conversation_id = p_conversation and role = 'patient';
  if v_mine is null or v_latest is null or v_latest > v_mine then return null; end if;
  if v_conv.agent_lease_until > now() then return null; end if;
  update public.conversations set agent_lease_until = now() + interval '90 seconds', agent_seen_id = v_latest
  where id = p_conversation;
  return v_latest;
end $$;

-- Ends a run. If patient messages arrived meanwhile, keeps the lease and returns the newest id
-- (the caller answers again); otherwise releases it and returns null. With p_give_up the lease
-- is released anyway and a waiting message is flagged for the front desk.
create or replace function public.agent_release(p_conversation uuid, p_seen bigint, p_give_up boolean default false)
returns bigint language plpgsql volatile security definer set search_path = '' as $$
declare v_latest bigint;
begin
  perform 1 from public.conversations where id = p_conversation for update;
  select max(id) into v_latest from public.conversation_messages where conversation_id = p_conversation and role = 'patient';
  if v_latest > coalesce(p_seen, 0) and not p_give_up then
    update public.conversations set agent_lease_until = now() + interval '90 seconds', agent_seen_id = v_latest
    where id = p_conversation;
    return v_latest;
  end if;
  update public.conversations set agent_lease_until = null,
    needs_attention = needs_attention or (p_give_up and v_latest > coalesce(p_seen, 0)),
    handoff_reason = case when p_give_up and v_latest > coalesce(p_seen, 0)
                          then 'A patient message is waiting for a reply' else handoff_reason end
  where id = p_conversation;
  return null;
end $$;

-- ─── 5. Shadow mode drafts ──────────────────────────────────────────────────
create or replace function public.agent_draft(p_conversation uuid, p_body text, p_actions jsonb)
returns void language sql volatile security definer set search_path = '' as $$
  update public.conversations
  set draft = jsonb_build_object('body', left(p_body, 4096), 'actions', coalesce(p_actions, '[]'::jsonb), 'at', now()),
      needs_attention = true,
      handoff_reason = coalesce(nullif(handoff_reason, ''), 'Draft reply awaiting approval')
  where id = p_conversation;
$$;

-- ─── Grants ─────────────────────────────────────────────────────────────────
do $$
declare f text;
begin
  foreach f in array array[
    'public.set_channel(text)', 'public.refresh_displaced(uuid)', 'public.log_outbound(uuid, text, text)',
    'public.agent_claim(uuid, text)', 'public.agent_release(uuid, bigint, boolean)',
    'public.agent_draft(uuid, text, jsonb)', 'public.agent_owned(uuid, text, uuid)',
    'public.book_core(uuid, uuid, uuid, uuid, timestamptz, text, text, text, text)',
    'public.reschedule_core(uuid, timestamptz, uuid, uuid)', 'public.appointment_view(uuid)',
    'public.api_clinic(text)', 'public.manage_appt_id(text)',
    'public.time_off_displace()', 'public.appointment_clear_displaced()'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function %s to service_role', f);
    end if;
  end loop;
end $$;
