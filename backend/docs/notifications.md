# In-app notifications

The existing authenticate middleware verifies a Supabase bearer token using SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. The router uses req.user.id and req.supabase only. The repository uses exact counts and two recipient-scoped RPCs. No new credentials are needed for reads.

## HTTP contract

Use the existing frontend API origin (NEXT_PUBLIC_API_URL) and the signed-in session's current access token. Send no request body. All four routes return 200 JSON and Cache-Control: no-store on success.

```http
GET /api/notifications?page=1&limit=20 HTTP/1.1
Authorization: Bearer <access-token>
```

```json
{"notifications":[{"id":"00000000-0000-4000-8000-000000000001","title":"Welcome","message":"Profile ready","category":"account","is_read":false,"created_at":"2026-12-24T10:00:00Z","read_at":null}],"page":1,"limit":20}
```

Page defaults to 1 (1–10000), limit to 20 (1–100). Order is created_at then id, both descending. Offset pages may shift after inserts. Deduplicate by id and refresh page one. Render title and message as plain text. Never cache across sessions. Refresh the badge after writes and re-fetch on sign-in.

| Request with the same Authorization header | Example response |
|---|---|
| GET /api/notifications/unread-count | `{"unread_count":2}` |
| PATCH /api/notifications/00000000-0000-4000-8000-000000000001/read | `{"id":"00000000-0000-4000-8000-000000000001","is_read":true,"read_at":"2026-12-24T10:01:00Z"}` |
| PATCH /api/notifications/read-all | `{"updated":2}` |

Repeated reads preserve the first timestamp. Repeated bulk reads return zero unless new rows arrived. Missing and foreign IDs both return 404 NOTIFICATION_NOT_FOUND. Other errors use `{"error":{"code":"INVALID_INPUT"}}` with 400 INVALID_INPUT, 401 AUTH_REQUIRED, 404 NOT_FOUND for unsupported routes, 503 AUTH_SERVICE_UNAVAILABLE or NOTIFICATIONS_UNAVAILABLE, and 500 INTERNAL_ERROR.

## Trusted backend events only

Use a dedicated, injected server-only Supabase writer with service_role privileges and no user session. Keep any elevated secret in server secret storage, never in public configuration. No writer is initialized by the router. The emitting module must verify the event and derive the recipient from authoritative records. Never forward request bodies.

```js
import { notificationCreator } from './notificationCreator.js';
const createNotification = notificationCreator(writer);
await createNotification({ userId: sellerId, title: 'Payment received',
  message: 'Your sale was confirmed.', category: 'payment', metadata: { event_id: eventId } });
await createNotification({ userId: partnerId, title: 'Commission recorded',
  message: 'Your commission was credited.', category: 'commission' });
```

Required fields are userId (profile UUID), title (1–150 trimmed), message (1–2000 trimmed) and category. Suggested events include account changes (account), publication (product), listing approval (marketplace), settled sales (payment), credited earnings (commission) and per-recipient announcements (platform_announcement). Optional metadata is a flat object with up to ten lowercase snake_case keys (1–40 characters), booleans, finite numbers or strings up to 200 characters, at most 3000 JSON bytes. Use only non-sensitive references. Never include credentials, payment payloads, card or bank data, private URLs or personal financial details in any field.

Returns { created: true } after insert. Catch NotificationError with code INVALID_INPUT or NOTIFICATIONS_UNAVAILABLE. No automatic retries or uniqueness by event. Deduplicate upstream by event ID, category and recipient with a durable event ledger. Reconcile ambiguous results before retrying.

## Database and verification

Review supabase/migrations/20261224000100_notifications.sql before approval. Confirm profiles.id equals auth.uid(), the FK cascade is appropriate and the trusted function owner owns the table. Recipient RLS and column grants exclude metadata. Anonymous access and direct client writes are denied. SECURITY DEFINER functions use an empty search path and derive the recipient from auth.uid(). Only authenticated users have application RPC execution grants. The service role receives insert privileges on creation fields only.

From backend run `node --test --test-concurrency=1 tests/*.test.js`. These tests use fake Supabase calls, test identities and temporary loopback servers.

After approval only, apply the migration to a disposable Supabase test database with two unused test profiles. As migration owner with role switching, run each script from the repo root against that isolated connection using `psql -X -v ON_ERROR_STOP=1 -f supabase/tests/notifications.sql` and `psql -X -v ON_ERROR_STOP=1 -f supabase/tests/notifications_rls.sql`. Each rolls back. Verify real PostgREST insert with minimal return, JWTs for both recipients, anonymous and expired sessions, counts across pages, concurrent reads, FK cascade and no private metadata in API responses. No shared or production tests.

## Dashboard integration

The existing dashboard uses frontend/components/dashboard-header.tsx. Its notification bell opens the latest five items. /dashboard/notifications uses the same component in history mode behind the dashboard's server-side getClaims check and Suspense boundary. The dashboard content, product workspace and sign-out implementation are unchanged.

frontend/components/use-notifications.ts obtains the current browser Supabase session for each refresh or mutation. frontend/lib/notifications.ts exports notificationApi(accessToken, abortSignal) with history(page), count(), read(id) and readAll(). Set NEXT_PUBLIC_API_URL to the backend origin, plus NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY for the existing auth client. Only public client settings belong here.

Each active view shares one in-memory feed across badge, panel and history. Refresh on entry, opening, returning to a visible tab and successful writes. No polling. The hook cancels stale requests, prevents double writes and clears data on account changes or cleanup. HTTP 401 returns to login. Errors offer a refresh without replaying a write. A failed refresh hides the badge until a confirmed count is available. The badge caps at 99+ while the accessible name and list display the full count.

The panel anchors to the bell on desktop and uses viewport gutters with internal scrolling on phones. Escape returns focus to the bell. Outside pointer or keyboard focus dismisses the panel. History uses previous and next controls for 20 rows per page. An exact multiple of 20 can produce a final empty page since the API has no total.

### Frontend verification

From frontend with locked dependencies installed run sequentially on Node 22.23 or later:

```powershell
node --experimental-strip-types --test tests/notifications.test.mjs
.\node_modules\.bin\next.cmd typegen
.\node_modules\.bin\tsc.cmd --noEmit --incremental false
npm.cmd run lint
npm.cmd run build
```

API tests mock fetch. For isolated browser checks mount DashboardHeader with test session and API doubles only in a test harness. Check 320px and desktop widths, badge values 0/1/123, opening without reads, Escape and focus return, outside click, loading, empty and retry, next/previous, delayed and rejected writes, double clicks, account change during a delayed request and 401 redirect. The build needs public Supabase settings even for login prerendering. Replace any compile-only settings and rebuild before live testing.

After database approval verify signed-in navigation, real expiry, user isolation, CORS, count reconciliation and existing product/upload behavior against a development environment. Keep fixtures outside the application.
