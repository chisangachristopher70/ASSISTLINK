-- ============================================================================
-- AssistLink — initial schema
-- Milestone 1 / 5 foundation: profiles, devices, sessions, consent, events,
-- shared files. Designed for Postgres 15+ on Supabase with RLS enabled on
-- every tenant-owned table.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
do $$ begin
  create type participant_role as enum ('device_owner', 'support_agent');
exception when duplicate_object then null; end $$;

do $$ begin
  create type session_status as enum ('waiting','pending_approval','active','paused','ended','expired');
exception when duplicate_object then null; end $$;

do $$ begin
  create type capability_key as enum ('screen_view','remote_input','file_transfer');
exception when duplicate_object then null; end $$;

do $$ begin
  create type consent_state as enum ('not_requested','pending','granted','denied','revoked');
exception when duplicate_object then null; end $$;

do $$ begin
  create type consent_method as enum ('web_dialog','android_media_projection','android_accessibility_settings','android_notification_action');
exception when duplicate_object then null; end $$;

do $$ begin
  create type event_severity as enum ('info','notice','warning','critical');
exception when duplicate_object then null; end $$;

do $$ begin
  create type file_status as enum ('awaiting_approval','accepted','rejected');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  email         text,
  display_name  text not null default 'AssistLink user',
  avatar_seed   text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Devices (enrolled Android companions)
-- ---------------------------------------------------------------------------
create table if not exists public.devices (
  id                    uuid primary key default gen_random_uuid(),
  owner_id              uuid not null references public.profiles(id) on delete cascade,
  name                  text not null,
  model                 text not null default 'Unknown',
  android_version       text not null default 'Unknown',
  app_version           text not null default 'unknown',
  companion_installed   boolean not null default false,
  screen_capture        boolean not null default false,
  accessibility_control boolean not null default false,
  file_transfer         boolean not null default true,
  enrolled_at           timestamptz not null default now(),
  last_seen_at          timestamptz not null default now(),
  unique (owner_id, name)
);

-- ---------------------------------------------------------------------------
-- Sessions
-- ---------------------------------------------------------------------------
create table if not exists public.sessions (
  id                     uuid primary key default gen_random_uuid(),
  code                   text not null unique check (code ~ '^[A-Z0-9]{4}-[A-Z0-9]{4}$'),
  status                 session_status not null default 'waiting',
  created_by             uuid not null references public.profiles(id) on delete cascade,
  creator_role           participant_role not null,
  ttl_minutes            integer not null check (ttl_minutes between 5 and 240),
  requested_capabilities capability_key[] not null default '{screen_view}',
  created_at             timestamptz not null default now(),
  expires_at             timestamptz not null,
  ended_at               timestamptz,
  end_reason             text,
  last_activity_at       timestamptz not null default now()
);

create index if not exists sessions_status_idx on public.sessions (status);
create index if not exists sessions_created_by_idx on public.sessions (created_by);
create index if not exists sessions_expires_at_idx on public.sessions (expires_at);

-- ---------------------------------------------------------------------------
-- Participants
-- ---------------------------------------------------------------------------
create table if not exists public.session_participants (
  id           uuid primary key default gen_random_uuid(),
  session_id   uuid not null references public.sessions(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  role         participant_role not null,
  display_name text not null,
  device_name  text not null default 'Web browser',
  platform     text not null default 'web',
  android_version text,
  app_version  text,
  joined_at    timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  left_at      timestamptz,
  unique (session_id, user_id)
);

create index if not exists participants_session_idx on public.session_participants (session_id);
create index if not exists participants_user_idx on public.session_participants (user_id);

-- ---------------------------------------------------------------------------
-- Consent grants — one row per session/capability
-- ---------------------------------------------------------------------------
create table if not exists public.consent_grants (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references public.sessions(id) on delete cascade,
  capability  capability_key not null,
  state       consent_state not null default 'not_requested',
  method      consent_method,
  granted_by  uuid references public.profiles(id) on delete set null,
  granted_at  timestamptz,
  revoked_at  timestamptz,
  note        text,
  updated_at  timestamptz not null default now(),
  unique (session_id, capability)
);

-- ---------------------------------------------------------------------------
-- Security events (append-only, hash chained)
-- ---------------------------------------------------------------------------
create table if not exists public.security_events (
  id           uuid primary key default gen_random_uuid(),
  session_id   uuid references public.sessions(id) on delete cascade,
  session_code text,
  actor_id     uuid references public.profiles(id) on delete set null,
  actor_label  text not null,
  type         text not null,
  severity     event_severity not null default 'info',
  summary      text not null,
  metadata     jsonb not null default '{}'::jsonb,
  prev_hash    text not null,
  hash         text not null,
  created_at   timestamptz not null default now()
);

create index if not exists events_session_idx on public.security_events (session_id, created_at desc);
create index if not exists events_actor_idx on public.security_events (actor_id, created_at desc);

-- Append-only guard: block UPDATE/DELETE from client roles.
create or replace function public.security_events_block_mutation()
returns trigger language plpgsql as $$
begin
  raise exception 'security_events is append-only';
end $$;

drop trigger if exists security_events_no_update on public.security_events;
create trigger security_events_no_update
  before update or delete on public.security_events
  for each row execute function public.security_events_block_mutation();

-- ---------------------------------------------------------------------------
-- Shared files
-- ---------------------------------------------------------------------------
create table if not exists public.shared_files (
  id             uuid primary key default gen_random_uuid(),
  session_id     uuid not null references public.sessions(id) on delete cascade,
  uploader_id    uuid not null references public.profiles(id) on delete cascade,
  name           text not null,
  mime           text not null,
  size_bytes     bigint not null check (size_bytes > 0 and size_bytes <= 26214400),
  storage_path   text not null,
  sha256         text not null,
  status         file_status not null default 'awaiting_approval',
  responded_at   timestamptz,
  responded_by   uuid references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now()
);

create index if not exists files_session_idx on public.shared_files (session_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Helper: current user participates in session?
-- ---------------------------------------------------------------------------
create or replace function public.is_session_participant(p_session uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from session_participants
    where session_id = p_session and user_id = auth.uid()
  );
$$;

create or replace function public.is_session_creator(p_session uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from sessions where id = p_session and created_by = auth.uid()
  );
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles              enable row level security;
alter table public.devices               enable row level security;
alter table public.sessions              enable row level security;
alter table public.session_participants  enable row level security;
alter table public.consent_grants        enable row level security;
alter table public.security_events       enable row level security;
alter table public.shared_files          enable row level security;

-- profiles
drop policy if exists profiles_select_self on public.profiles;
create policy profiles_select_self on public.profiles
  for select using (id = auth.uid());

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self on public.profiles
  for insert with check (id = auth.uid());

-- devices
drop policy if exists devices_owner_all on public.devices;
create policy devices_owner_all on public.devices
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- sessions: creator or existing participant can read; creator inserts.
drop policy if exists sessions_select_member on public.sessions;
create policy sessions_select_member on public.sessions
  for select using (created_by = auth.uid() or public.is_session_participant(id));

drop policy if exists sessions_insert_creator on public.sessions;
create policy sessions_insert_creator on public.sessions
  for insert with check (created_by = auth.uid());

-- Participants join by knowing the code; insert allowed for the joining user.
drop policy if exists participants_select_member on public.session_participants;
create policy participants_select_member on public.session_participants
  for select using (user_id = auth.uid() or public.is_session_participant(session_id));

drop policy if exists participants_insert_self on public.session_participants;
create policy participants_insert_self on public.session_participants
  for insert with check (user_id = auth.uid());

drop policy if exists participants_update_self on public.session_participants;
create policy participants_update_self on public.session_participants
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- consent grants: readable by participants, writable only through RPC below.
drop policy if exists consent_select_member on public.consent_grants;
create policy consent_select_member on public.consent_grants
  for select using (public.is_session_participant(session_id));

-- events: readable by participants, insertable only through RPC.
drop policy if exists events_select_member on public.security_events;
create policy events_select_member on public.security_events
  for select using (
    session_id is null and actor_id = auth.uid()
    or session_id is not null and public.is_session_participant(session_id)
  );

-- shared files: participants can read metadata for their session.
drop policy if exists files_select_member on public.shared_files;
create policy files_select_member on public.shared_files
  for select using (public.is_session_participant(session_id));

-- ---------------------------------------------------------------------------
-- RPC: server-side mutations (security definer, explicit auth checks)
-- ---------------------------------------------------------------------------

-- Atomically create a session with consents and the first event.
create or replace function public.create_session(
  p_ttl_minutes integer,
  p_capabilities capability_key[],
  p_role participant_role,
  p_code text,
  p_actor_label text,
  p_device_name text default 'Web browser'
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_session public.sessions;
  v_cap capability_key;
  v_prev text := repeat('0', 64);
  v_hash text;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if p_ttl_minutes < 5 or p_ttl_minutes > 240 then raise exception 'invalid ttl'; end if;

  insert into sessions (code, created_by, creator_role, ttl_minutes, requested_capabilities, expires_at, status)
  values (p_code, v_uid, p_role, p_ttl_minutes, p_capabilities,
          now() + (p_ttl_minutes || ' minutes')::interval,
          case when p_role = 'support_agent' then 'waiting' else 'pending_approval' end)
  returning * into v_session;

  insert into session_participants (session_id, user_id, role, display_name, device_name, platform)
  values (v_session.id, v_uid, p_role, coalesce(p_actor_label, 'Participant'), p_device_name, 'web');

  foreach v_cap in array p_capabilities loop
    insert into consent_grants (session_id, capability, state)
    values (v_session.id, v_cap, 'not_requested')
    on conflict (session_id, capability) do nothing;
  end loop;

  v_hash := encode(digest(v_prev || chr(0) || v_session.id::text || '|session.created', 'sha256'), 'hex');
  insert into security_events (session_id, session_code, actor_id, actor_label, type, severity, summary, prev_hash, hash)
  values (v_session.id, v_session.code, v_uid, p_actor_label, 'session.created', 'info',
          'Temporary session created', v_prev, v_hash);

  return jsonb_build_object('id', v_session.id, 'code', v_session.code, 'expires_at', v_session.expires_at);
end $$;

-- Join a session by code (never returns the code itself to the wrong user).
create or replace function public.join_session(
  p_code text,
  p_role participant_role,
  p_display_name text,
  p_device_name text default 'Web browser',
  p_platform text default 'web'
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_session public.sessions;
  v_prev text;
  v_hash text;
  v_existing uuid;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;

  select * into v_session from sessions where code = upper(p_code) for update;
  if v_session.id is null then
    insert into security_events (session_code, actor_id, actor_label, type, severity, summary, prev_hash, hash)
    values (upper(p_code), v_uid, coalesce(p_display_name,'Unknown'), 'session.join_failed', 'warning',
            'Join attempt for unknown code', repeat('0',64),
            encode(digest(repeat('0',64) || chr(0) || 'session.join_failed', 'sha256'), 'hex'));
    raise exception 'session not found';
  end if;

  if v_session.status in ('ended','expired') or v_session.expires_at <= now() then
    if v_session.status not in ('ended','expired') then
      update sessions set status = 'expired', ended_at = now(), end_reason = 'ttl_elapsed' where id = v_session.id;
    end if;
    raise exception 'session is no longer active';
  end if;

  select id into v_existing from session_participants where session_id = v_session.id and user_id = v_uid;
  if v_existing is null then
    insert into session_participants (session_id, user_id, role, display_name, device_name, platform)
    values (v_session.id, v_uid, p_role, p_display_name, p_device_name, p_platform);

    select hash into v_prev from security_events where session_id = v_session.id order by created_at desc limit 1;
    v_prev := coalesce(v_prev, repeat('0',64));
    v_hash := encode(digest(v_prev || chr(0) || v_session.id::text || '|session.joined|' || v_uid::text, 'sha256'), 'hex');
    insert into security_events (session_id, session_code, actor_id, actor_label, type, severity, summary, prev_hash, hash)
    values (v_session.id, v_session.code, v_uid, p_display_name, 'session.joined', 'notice',
            p_display_name || ' joined as ' || p_role, v_prev, v_hash);
  end if;

  update sessions set status = case when status = 'waiting' then 'pending_approval' else status end,
    last_activity_at = now()
  where id = v_session.id;

  return jsonb_build_object('id', v_session.id, 'code', v_session.code, 'status', v_session.status);
end $$;

-- Device owner approves or denies a capability in a session.
create or replace function public.set_consent(
  p_session uuid,
  p_capability capability_key,
  p_state consent_state,
  p_method consent_method default 'web_dialog',
  p_actor_label text default 'Device owner'
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_role participant_role;
  v_prev text;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select role into v_role from session_participants where session_id = p_session and user_id = v_uid;
  if v_role is distinct from 'device_owner' then
    raise exception 'only the device owner can change consent';
  end if;

  insert into consent_grants (session_id, capability, state, method, granted_by, granted_at, revoked_at, updated_at)
  values (p_session, p_capability, p_state, p_method,
          case when p_state = 'granted' then v_uid else null end,
          case when p_state = 'granted' then now() else null end,
          case when p_state in ('revoked','denied') then now() else null end, now())
  on conflict (session_id, capability) do update
    set state = excluded.state, method = excluded.method,
        granted_by = excluded.granted_by, granted_at = excluded.granted_at,
        revoked_at = excluded.revoked_at, updated_at = now();

  if p_state = 'granted' then
    update sessions set status = 'active', last_activity_at = now()
    where id = p_session and status = 'pending_approval';
  end if;

  select hash into v_prev from security_events where session_id = p_session order by created_at desc limit 1;
  v_prev := coalesce(v_prev, repeat('0',64));
  insert into security_events (session_id, session_code, actor_id, actor_label, type, severity, summary, prev_hash, hash)
  select p_session, s.code, v_uid, p_actor_label,
         (case p_state when 'granted' then 'consent.granted' when 'denied' then 'session.denied' else 'consent.revoked' end),
         'notice',
         'Consent ' || p_state || ' for ' || p_capability,
         v_prev,
         encode(digest(v_prev || chr(0) || p_session::text || '|consent|' || p_capability || '|' || p_state, 'sha256'), 'hex')
  from sessions s where s.id = p_session;
end $$;

-- End a session immediately (either participant).
create or replace function public.end_session(p_session uuid, p_reason text default 'owner_ended')
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_prev text;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if not public.is_session_participant(p_session) and not public.is_session_creator(p_session) then
    raise exception 'not authorised';
  end if;

  update sessions set status = 'ended', ended_at = now(), end_reason = p_reason
  where id = p_session and status in ('waiting','pending_approval','active','paused');

  select hash into v_prev from security_events where session_id = p_session order by created_at desc limit 1;
  v_prev := coalesce(v_prev, repeat('0',64));
  insert into security_events (session_id, session_code, actor_id, actor_label, type, severity, summary, prev_hash, hash)
  select p_session, s.code, v_uid, 'Participant', 'session.ended', 'notice',
         'Session ended: ' || p_reason, v_prev,
         encode(digest(v_prev || chr(0) || p_session::text || '|session.ended|' || p_reason, 'sha256'), 'hex')
  from sessions s where s.id = p_session;
end $$;

-- Expire stale sessions (call from a scheduled job / cron).
create or replace function public.expire_stale_sessions()
returns integer
language plpgsql security definer set search_path = public as $$
declare v_count integer;
begin
  with expired as (
    update sessions set status = 'expired', ended_at = now(), end_reason = 'ttl_elapsed'
    where status in ('waiting','pending_approval','active','paused') and expires_at <= now()
    returning id, code
  )
  insert into security_events (session_id, session_code, actor_label, type, severity, summary, prev_hash, hash)
  select id, code, 'System', 'session.expired', 'info', 'Session expired after TTL', repeat('0',64),
         encode(digest(repeat('0',64) || chr(0) || id::text || '|session.expired', 'sha256'), 'hex')
  from expired;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- Verify the event hash chain for a session.
create or replace function public.verify_event_chain(p_session uuid)
returns table (chain_valid boolean, broken_at uuid, checked integer)
language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_prev text := repeat('0',64);
  v_ok boolean := true;
  v_broken uuid := null;
  v_count integer := 0;
begin
  if not public.is_session_participant(p_session) then
    raise exception 'not authorised';
  end if;
  for r in select * from security_events where session_id = p_session order by created_at asc, id asc loop
    v_count := v_count + 1;
    if r.prev_hash <> v_prev then
      v_ok := false; v_broken := r.id; exit;
    end if;
    v_prev := r.hash;
  end loop;
  return query select v_ok, v_broken, v_count;
end $$;

revoke all on function public.create_session(integer, capability_key[], participant_role, text, text, text) from public;
revoke all on function public.join_session(text, participant_role, text, text, text) from public;
revoke all on function public.set_consent(uuid, capability_key, consent_state, consent_method, text) from public;
revoke all on function public.end_session(uuid, text) from public;
revoke all on function public.expire_stale_sessions() from public;

-- ---------------------------------------------------------------------------
-- RPC: client-originated audit events (screen share start/stop, etc.)
-- The client cannot choose the actor; it is always auth.uid().
-- ---------------------------------------------------------------------------
create or replace function public.append_client_event(
  p_session uuid,
  p_type text,
  p_summary text
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_prev text;
  v_code text;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if p_type not in ('screen.share_started','screen.share_stopped','control.requested') then
    raise exception 'unsupported event type';
  end if;
  if not public.is_session_participant(p_session) then
    raise exception 'not authorised';
  end if;

  select code into v_code from sessions where id = p_session;
  select hash into v_prev from security_events where session_id = p_session order by created_at desc limit 1;
  v_prev := coalesce(v_prev, repeat('0',64));

  insert into security_events (session_id, session_code, actor_id, actor_label, type, severity, summary, prev_hash, hash)
  values (
    p_session, v_code, v_uid, 'Participant', p_type,
    case when p_type = 'control.requested' then 'warning'::event_severity else 'notice'::event_severity end,
    left(p_summary, 200), v_prev,
    encode(digest(v_prev || chr(0) || p_session::text || '|' || p_type || '|' || left(p_summary,200), 'sha256'), 'hex')
  );
end $$;

-- ---------------------------------------------------------------------------
-- RPC: agent asks the device owner to enable input assistance.
-- A request, never a grant: only set_consent (owner role) can enable input.
-- ---------------------------------------------------------------------------
create or replace function public.request_control(p_session uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_role participant_role;
  v_status session_status;
  v_prev text;
  v_code text;
  v_caps capability_key[];
begin
  if v_uid is null then raise exception 'not authenticated'; end if;

  select sp.role, s.status, s.code, s.requested_capabilities
    into v_role, v_status, v_code, v_caps
  from session_participants sp
  join sessions s on s.id = sp.session_id
  where sp.session_id = p_session and sp.user_id = v_uid;

  if v_role is null then raise exception 'not a participant'; end if;
  if v_role <> 'support_agent' then raise exception 'only the support agent can request input'; end if;
  if v_status <> 'active' then raise exception 'session must be active'; end if;
  if not ('remote_input' = any (v_caps)) then raise exception 'input assistance was not requested for this session'; end if;

  select hash into v_prev from security_events where session_id = p_session order by created_at desc limit 1;
  v_prev := coalesce(v_prev, repeat('0',64));

  insert into security_events (session_id, session_code, actor_id, actor_label, type, severity, summary, prev_hash, hash)
  values (p_session, v_code, v_uid, 'Support agent', 'control.requested', 'warning',
          'Support agent requested input assistance — waiting for device owner approval', v_prev,
          encode(digest(v_prev || chr(0) || p_session::text || '|control.requested', 'sha256'), 'hex'));
end $$;

revoke all on function public.append_client_event(uuid, text, text) from public;
revoke all on function public.request_control(uuid) from public;

-- ---------------------------------------------------------------------------
-- RPC: device owner pauses or resumes a live session.
-- ---------------------------------------------------------------------------
create or replace function public.set_session_paused(
  p_session uuid,
  p_paused boolean
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_role participant_role;
  v_prev text;
  v_code text;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;

  select role into v_role from session_participants where session_id = p_session and user_id = v_uid;
  if v_role is distinct from 'device_owner' then
    raise exception 'only the device owner can pause or resume';
  end if;

  update sessions
     set status = case when p_paused then 'paused'::session_status else 'active'::session_status end,
         last_activity_at = now()
   where id = p_session and status in ('active','paused')
   returning code into v_code;

  if v_code is null then raise exception 'session is not running'; end if;

  select hash into v_prev from security_events where session_id = p_session order by created_at desc limit 1;
  v_prev := coalesce(v_prev, repeat('0',64));

  insert into security_events (session_id, session_code, actor_id, actor_label, type, severity, summary, prev_hash, hash)
  values (p_session, v_code, v_uid, 'Device owner',
          case when p_paused then 'session.paused' else 'session.resumed' end,
          'notice',
          case when p_paused then 'Device owner paused the session' else 'Device owner resumed the session' end,
          v_prev,
          encode(digest(v_prev || chr(0) || p_session::text || '|pause:' || p_paused::text, 'sha256'), 'hex'));
end $$;

revoke all on function public.set_session_paused(uuid, boolean) from public;
