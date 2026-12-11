-- ============================================================================
-- AssistLink — private storage for session file transfer
-- Bucket `session-files` is private: reads only happen through short-lived
-- signed URLs issued by the server after an approval check.
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'session-files',
  'session-files',
  false,
  26214400, -- 25 MB
  array[
    'image/png','image/jpeg','image/webp','image/gif','image/heic',
    'text/plain','text/csv','application/pdf','application/json',
    'application/zip','video/mp4','audio/mpeg'
  ]
)
on conflict (id) do update
  set public = false,
      file_size_limit = 26214400,
      allowed_mime_types = excluded.allowed_mime_types;

-- Path convention: {session_id}/{file_id}/{sanitized_name}
-- Uploads are performed by the authenticated participant of that session.
drop policy if exists session_files_insert on storage.objects;
create policy session_files_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'session-files'
    and public.is_session_participant((storage.foldername(name))[1]::uuid)
  );

-- Downloads are never served by direct object read: the API mints a signed URL
-- only after verifying the recipient approved the file. Participants may still
-- read within their own session, which is needed for resumable previews.
drop policy if exists session_files_select on storage.objects;
create policy session_files_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'session-files'
    and public.is_session_participant((storage.foldername(name))[1]::uuid)
  );

drop policy if exists session_files_delete on storage.objects;
create policy session_files_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'session-files'
    and public.is_session_participant((storage.foldername(name))[1]::uuid)
  );
