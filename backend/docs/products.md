# Proposed product API

All paths, JSON shapes, field names, limits, status rules and authentication interfaces are provisional. No routes are registered. Content format, storage, pricing, currency and purchase access remain undecided. No content, files or price fields are accepted.

Private operations require a verified creator ID from future authentication middleware. Never read that ID from client input. Scope every operation to the creator. Anonymous access is limited to the public lookup.

| Method and path | JSON body | Success | Additional errors |
|---|---|---|---|
| POST /api/products | title, optional description | 201 owner product | 400 |
| GET /api/products | none | 200 array of own products, including drafts | — |
| GET /api/products/:id | none | 200 owner product | 404 |
| PATCH /api/products/:id | title and/or description | 200 updated owner product | 400, 404, 409, 422 |
| DELETE /api/products/:id | none | 204 empty | 404, 409 |
| PATCH /api/products/:id/publish | none | 200 published owner product | 404, 409, 422 |
| PATCH /api/products/:id/unpublish | none | 200 draft owner product | 404, 409 |
| GET /api/public/products/:slug | none | 200 public product | 404 |

Example create body and resulting owner representation

```json
{"title":"Book","description":"A short guide"}
```

```json
{"id":"p","creator_id":"a","title":"Book","description":"A short guide","status":"draft","slug":"book-550e8400-e29b-41d4-a716-446655440000"}
```

After publication the public response contains only these two fields. Treat title and slug as public metadata. Never include protected content, private URLs or storage keys. Avoid stale public caches after unpublishing.

```json
{"title":"Book","slug":"book-550e8400-e29b-41d4-a716-446655440000"}
```

Trim strings before checking lengths. Title requires 1–150 UTF-16 code units. Description defaults to empty and allows up to 2,000. Reject unknown keys, empty patches and non-string values. Only drafts can publish. Both fields must remain nonblank while published. Only published products can return to draft. Renaming and status changes preserve the original slug.

Proposed error body is `{"error":{"code":"INVALID_INPUT"}}`. Use 400 INVALID_INPUT for malformed input or blank identifiers, 401 AUTH_REQUIRED for missing or invalid authentication, 404 PRODUCT_NOT_FOUND for missing, foreign or hidden products, 409 INVALID_TRANSITION for repeated transitions, 409 PRODUCT_CHANGED for conditional write conflicts, 422 NOT_PUBLISHABLE for incomplete publication data and 503 PRODUCT_STORE_UNAVAILABLE for repository failures on any endpoint. Never forward raw adapter errors.

## Future adapter

Inject insert(fields), listOwned(owner), findOwned(owner,id), updateOwned(owner,id,expectedStatus,changes), deleteOwned(owner,id,expectedStatus) and findPublished(slug). Return projected owner rows for inserts, reads and updates, an array for lists, and a boolean for deletion. Use null for absent rows or unmatched updates. Filter published status in the database too. Enforce owner and expected status atomically on writes, validate publication constraints in storage, and enforce unique slugs with a database constraint and bounded retry on slug collisions. Confirm deletion policy and access policies before integration.

Run `node --test tests/products.test.js` from backend. These unit tests use fakes only. HTTP, authentication, database constraints and access policies need separate integration tests.

## Express integration

The isolated router uses Express 5. Once shared dependencies are approved, mount it once under /api in the backend entry point. This example assumes the team supplies productRepository and authenticate. Mount before any global JSON parser so the route-local 32 KiB limit and malformed JSON handling apply.

```js
import { createProductService } from './products.js';
import { createProductRouter } from './productRouter.js';

const service = createProductService(productRepository);
app.use('/api', createProductRouter({ service, authenticate }));
```

See [integration checklist](product-integration.md) for the provisional req.user.id contract, database responsibilities and pending decisions. Additional errors are 413 BODY_TOO_LARGE and 500 INTERNAL_ERROR. Bodyless private actions reject supplied JSON with 400 INVALID_INPUT.

Frontend clients should use the configured API origin, attach team-approved credentials only for private calls and send application/json for creation and edits. For example, POST /api/products with the example body above, then PATCH /api/products/p with `{"title":"New title"}` and PATCH /api/products/p/publish with no body. Expect 200 with the updated owner object and unchanged slug on each PATCH. Use the returned slug for the proposed /p/[slug] page and fetch the public endpoint without caching. Treat 404 as unavailable, refresh on 409 and skip JSON parsing for 204. Never send creator_id or status.

From backend run `node --test tests/products.test.js tests/productRouter.test.js`. The HTTP suite exercises all eight endpoints via native fetch against loopback Express servers with test-only identities and repositories. No production server registration, real authentication or Supabase verification is implied.
