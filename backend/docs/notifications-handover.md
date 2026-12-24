# In-app notifications handover

**Local branch** `feature/notifications` starts at `1739de5` (origin/feature/authentication, protected dashboard and document uploads). `4100c0b` adds the backend and SQL. `6b1764a` adds the UI. The final verification commit adds this guide, a loopback integration test and stronger RLS tests. See [API and UI details](notifications.md).

Ready for independent branch review after publication approval. Live database behavior, real sessions and deployment are pending. No event producers are wired yet.

## Runtime contract

The dashboard and /dashboard/notifications check Supabase claims on the server. frontend/components/dashboard-header.tsx supplies the bell, five recent items and paginated history. frontend/components/use-notifications.ts shares the active feed, cancels superseded requests and clears prior account data. frontend/lib/notifications.ts uses a session bearer token. No private history is persisted. The dashboard still mounts ProductWorkspace and DocumentUpload.

backend/src/server.js mounts notificationRouter.js at /api/notifications. Every route uses the existing authenticate middleware and req.supabase, never a privileged client. Successful requests return 200 with no-store. Send no request body.

| Method and path | Response fields |
|---|---|
| GET /api/notifications?page=1&limit=20 | notifications, page, limit. Items contain id, title, message, category, created_at, is_read and read_at |
| GET /api/notifications/unread-count | unread_count (exact) |
| PATCH /api/notifications/:id/read | id, is_read, read_at (first read time) |
| PATCH /api/notifications/read-all | updated (newly changed rows) |

Missing and foreign UUIDs share the same 404. Invalid input returns 400. Session failures return 401 and trigger login. Database failures return a sanitized 503. Read receipts and counts refresh after writes. Separate requests do not guarantee a single database snapshot. Concurrent arrivals can shift offset pages or temporarily change the badge before the list catches up. Refresh on panel open or tab visibility. There is no polling or realtime transport.

## Trusted event producers

Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and FRONTEND_URL on the API. Set NEXT_PUBLIC_API_URL, NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY on the frontend. Only the trusted backend producer needs SUPABASE_SERVICE_ROLE_KEY from server secret storage. Never use it in a request client, test fixture, browser or public variable. The key has broad project privileges. Keep it private to the producer.

Example initialization from backend/src after configuration is loaded. The factory and input checks exist. Initialization, secret provisioning and calls by other modules remain the integrators' responsibility.

```js
import { createClient } from '@supabase/supabase-js';
import { notificationCreator } from './notificationCreator.js';

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw Error('Writer configuration missing');
const writer = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
});
const createNotification = notificationCreator(writer);
```

Choose one example per verified event. Resolve each UUID from authoritative records, verify the recipient's entitlement and commit the underlying event first. For announcements, authorize the audience and submit one per eligible profile.

```js
await createNotification({ userId: ownerId, category: 'account', title: 'Profile updated', message: 'Your profile changes were saved.' });
await createNotification({ userId: creatorId, category: 'product', title: 'Product published', message: 'Your product is available.' });
await createNotification({ userId: sellerId, category: 'marketplace', title: 'Listing approved', message: 'Your listing is live.' });
await createNotification({ userId: sellerId, category: 'payment', title: 'Payment received', message: 'Your sale was confirmed.', metadata: { event_id: opaqueEventId } });
await createNotification({ userId: partnerId, category: 'commission', title: 'Commission credited', message: 'Your earnings were updated.' });
await createNotification({ userId: recipientId, category: 'platform_announcement', title: 'Scheduled maintenance', message: 'The studio will be briefly unavailable.' });
```

The factory checks UUID format, not entitlement. Use trimmed titles of 1–150 and messages of 1–2000 characters. Optional flat metadata allows up to ten lowercase keys starting with a letter and containing letters, digits or underscores (40 characters max), finite numbers, booleans or strings up to 200 characters, 3000 serialized bytes total. Omit confidential payment details, tokens, raw webhook data and private URLs everywhere. The database separately caps JSONB text at 4096 bytes.

Success returns { created: true }. INVALID_INPUT requires correction. NOTIFICATIONS_UNAVAILABLE can represent an ambiguous write. Deduplicate upstream with a durable event ledger keyed by event, recipient and category. Reconcile before retrying. Metadata alone provides no uniqueness.

## Shared Supabase owner's checklist

- [ ] Obtain explicit approval and independently verify the isolated project reference, database and migration role before connecting. Never run these tests on a shared or production database.
- [ ] Confirm public.profiles exists with a unique UUID id equal to auth.uid(), including profile provisioning and approved ON DELETE CASCADE behavior. No independent profile DDL or prior SQL migration convention is present at the base. Check existing table, policy and RPC names, migration order and grants before installation.
- [ ] Review supabase/migrations/20261224000100_notifications.sql. The trusted table owner must own both SECURITY DEFINER functions. Confirm empty search paths, qualified objects, auth.uid() predicates and authenticated-only execution. Confirm service_role bypasses RLS as expected and has only the necessary insert columns on this table. No client INSERT, UPDATE, DELETE or TRUNCATE. No anonymous access. Recipient SELECT excludes metadata.
- [ ] In the approved disposable environment only, use the team's migration runner or an already verified psql connection with ON_ERROR_STOP. Apply that single reviewed migration once. Prepare two unused test profiles. Run the two rollback-only scripts separately as the migration owner, with role switching enabled. From repository root:

```sh
psql -X -v ON_ERROR_STOP=1 -f supabase/migrations/20261224000100_notifications.sql
psql -X -v ON_ERROR_STOP=1 -f supabase/tests/notifications.sql
psql -X -v ON_ERROR_STOP=1 -f supabase/tests/notifications_rls.sql
```

- [ ] Verify default unread state, title/message/category and timestamp checks, FK rejection and profile deletion cascade, chronological ordering and partial unread index. Check both simulated subjects, actual JWTs A and B, expired sessions, anonymous denial, protected metadata and minimal-return writer insertion via PostgREST.
- [ ] In two sessions for A, race single reads on one unread row, then single versus bulk and bulk versus bulk. Check one stable first timestamp and no double-counting or changes to B. Single reads lock the owned row. Bulk writes target only unread owned rows. The rollback scripts alone do not exercise concurrent sessions.
- [ ] Confirm CORS, real sign-out and account switching, product CRUD, document upload and the dashboard badge/history with the development frontend and API. Record results and obtain separate shared rollout approval.

## Reproduction and merge order

At N003, Node 22.23.5 passed 19 backend tests including the typed frontend client through real Express routes and Supabase SDK with simulated upstream HTTP, plus 3 frontend API tests. Run `node --test --test-concurrency=1 tests/*.test.js` in backend with the frontend source present, then the [frontend commands](notifications.md#frontend-verification). TypeScript, lint and nine-page Next compilation passed with process-only loopback settings and a placeholder public key. Rebuild with approved configuration before deployment.

Edge passed 16 isolated checks at 1200×800 and 320×680. To reproduce with a local React fixture, use the compiled CSS, mock Next navigation and Supabase sessions, intercept fetch and mount DashboardHeader first without history then with history. Start with 21 items, a 123 badge count and delayed first list. Check 99+, loading, focus on close, no read on open, Escape returns focus, no mobile overflow and outside dismissal. Check 20 items, next and previous, fail a PATCH with 503 then retry, double-click one read and return count 1, then bulk read and return 0. Hold a list response, switch to an empty account, release the old response and verify no old items. Return 401 on refresh and verify login redirect. These checks do not exercise live navigation, assistive technology or database policies.

At review origin/feature/authentication still equals the base. main, dev, frontend and backend lack six prerequisite commits. No remote notifications branch exists. Coordinate the target with the lead, publish only the feature branch after approval, integrate the authentication/dashboard prerequisites first, then verify the migration and backend before enabling the UI. Recheck server.js and dashboard/page.tsx against the chosen target, run regression checks, and review the combined diff. Integrate trusted producers separately. Do not merge the divergent product feature branch as a prerequisite.
