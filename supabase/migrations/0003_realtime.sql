-- ============================================================================
-- AssistLink — Realtime publication for signalling + live session activity
--
-- The web client subscribes to:
--   * `postgres_changes` on session_participants / sessions / consent_grants
--   * a broadcast channel `session:{id}` for WebRTC signalling messages
--
-- Broadcast is authorised with RLS through realtime.messages.
-- ============================================================================

alter publication supabase_realtime add table public.sessions;
alter publication supabase_realtime add table public.session_participants;
alter publication supabase_realtime add table public.consent_grants;
alter publication supabase_realtime add table public.shared_files;

-- Authorise Realtime broadcast on session channels for participants only.
drop policy if exists "session broadcast read" on realtime.messages;
create policy "session broadcast read"
on realtime.messages for select to authenticated
using (
  realtime.topic() like 'session:%'
  and public.is_session_participant(
    substring(realtime.topic() from 'session:(.*)')::uuid
  )
);

drop policy if exists "session broadcast write" on realtime.messages;
create policy "session broadcast write"
on realtime.messages for insert to authenticated
with check (
  realtime.topic() like 'session:%'
  and public.is_session_participant(
    substring(realtime.topic() from 'session:(.*)')::uuid
  )
);

-- Presence channel carries only ephemeral metadata and is likewise scoped.
drop policy if exists "session presence read" on realtime.messages;
create policy "session presence read"
on realtime.messages for select to authenticated
using (realtime.topic() like 'session:%' and public.is_session_participant(substring(realtime.topic() from 'session:(.*)')::uuid));

-- Realtime requires REPLICA IDENTITY FULL for reliable old-record payloads.
alter table public.session_participants replica identity full;
alter table public.consent_grants replica identity full;
alter table public.shared_files replica identity full;
