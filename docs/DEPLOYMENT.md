# Deployment

## 1. Create the Supabase project

1. Create a project at <https://supabase.com/dashboard>.
2. Enable the **Email** provider (Auth → Providers). Magic links are the default flow; password
   sign-in also works.
3. Set **Site URL** to your Vercel domain and add `https://YOUR_DOMAIN/auth/callback` to the
   redirect allow-list.

## 2. Apply the schema

Run the migrations in order. Either paste them into the SQL editor or use the CLI:

```bash
supabase link --project-ref YOUR_REF
supabase db push
```

Files:

| File | Contents |
|---|---|
| `0001_init.sql` | enums, tables, RLS policies, RPC functions, append-only trigger |
| `0002_storage.sql` | private `session-files` bucket + storage policies |
| `0003_realtime.sql` | publication + broadcast/presence authorisation |

Verify RLS is actually on:

```sql
select relname, relrowsecurity
from pg_class
where relnamespace = 'public'::regnamespace and relkind = 'r';
-- every row should be true
```

Schedule expiry (Database → Cron, once a minute):

```sql
select cron.schedule('expire-sessions', '* * * * *', $$ select public.expire_stale_sessions(); $$);
```

## 3. Environment variables

Copy `.env.example` to `.env.local` for development, or add the same keys in Vercel →
Settings → Environment Variables.

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes (prod) | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes (prod) | Browser/RLS key |
| `SUPABASE_SERVICE_ROLE_KEY` | yes (prod) | Signed URLs + audit writes |
| `ASSISTLINK_SECRET` | yes | HMAC for session cookies and device tokens |
| `TURN_URLS` / `TURN_SECRET` | recommended | Time-limited TURN credentials |
| `TURN_USERNAME` / `TURN_CREDENTIAL` | alternative | Static TURN credential |
| `ASSISTLINK_ALLOW_DEMO` | no | Set `false` to hard-disable the demo backend |

> Without the Supabase pair the app boots the in-memory demo backend. That is deliberate for
> evaluation, and it is labelled in the UI and on the landing page.

## 4. Deploy to Vercel

```bash
npm i -g vercel
vercel link
vercel env pull .env.local   # or add variables in the dashboard
vercel --prod
```

Build command `npm run build`, output is the standard Next.js server runtime. No edge-only APIs
are used (`node:crypto`, `Buffer` and `OkHttp`-style streaming require the Node runtime).

## 5. TURN server (coturn)

```bash
apt install coturn
# /etc/turnserver.conf
listening-port=3478
tls-listening-port=5349
fingerprint
lt-cred-mech
use-auth-secret
static-auth-secret=${TURN_SECRET}
realm=assistlink.example.com
cert=/etc/letsencrypt/live/turn.example.com/fullchain.pem
pkey=/etc/letsencrypt/live/turn.example.com/privkey.pem
no-multicast-peers
```

Open `3478/tcp+udp` and `5349/tcp+udp` (plus a UDP relay range such as `49160-49200`).
`/api/rtc/turn` mints a 5-minute credential for each authenticated client.

## 6. Smoke test the deployment

```bash
# landing + auth pages
curl -s -o /dev/null -w "%{http_code}\n" https://YOUR_DOMAIN/
curl -s -o /dev/null -w "%{http_code}\n" https://YOUR_DOMAIN/login

# unauthenticated APIs must refuse
curl -s https://YOUR_DOMAIN/api/rtc/turn          # {"error":"unauthorized"}
curl -s https://YOUR_DOMAIN/api/sessions/x/files  # {"error":"unauthorized"}
```

Then, signed in:

1. Create a session → a code appears.
2. Open a second browser profile, sign in as the other persona, join with the code.
3. As owner, grant screen viewing → the session flips to **active**.
4. Start a browser screen share → the agent's view fills with the stream.
5. Upload a file → it stays *awaiting approval* until the other side accepts.
6. Revoke consent → status becomes **paused**; resume restores it.
7. Disconnect → the room shows Ended and the audit trail lists every step.
8. Open `/audit` → "chain intact" with a checked-link count.

## 7. Operational checklist

- [ ] Rotate `ASSISTLINK_SECRET` on a schedule (invalidates all sessions; expected).
- [ ] Keep the service-role key server-only; audit Vercel environment scopes.
- [ ] Enable Supabase PITR / backups appropriate to your data policy.
- [ ] Wire `expire_stale_sessions()` into cron.
- [ ] Run the deletion runbook for files older than your retention window.
- [ ] Re-run `npm run test` and a manual two-browser session after each deploy.
