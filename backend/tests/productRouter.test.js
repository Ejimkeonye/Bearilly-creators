import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { createProductService } from '../src/products.js';
import { createProductRouter } from '../src/productRouter.js';

async function setup(t, overrides = {}) {
  const rows = new Map();
  function match(owner, id, status) {
    const row = rows.get(id);
    return row?.creator_id === owner && row.status === status;
  }
  const service = createProductService({
    insert(data) {
      const id = String(rows.size + 1);
      const row = { ...data, id, file_url: 'private', content: 'private' };
      rows.set(id, row);
      return row;
    },
    listOwned: owner => [...rows.values()].filter(row => row.creator_id === owner),
    // Exercise service checks even when the repository returns foreign rows or drafts.
    findOwned: (owner, id) => rows.get(id),
    findPublished: slug => [...rows.values()].find(row => row.slug === slug),
    updateOwned(owner, id, status, changes) {
      if (!match(owner, id, status)) return null;
      const updated = { ...rows.get(id), ...changes };
      rows.set(id, updated);
      return updated;
    },
    deleteOwned: (owner, id, status) => match(owner, id, status) && rows.delete(id),
    ...overrides
  });
  function authenticate(req, res, next) {
    const id = req.get('x-test-user');
    if (id === 'error') throw new Error('private');
    if (['a', 'b'].includes(id)) req.user = { id };
    next();
  }
  const app = express();
  app.use('/api', createProductRouter({ service, authenticate }));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  return async (method, path, expected, user, body, code) => {
    const headers = {};
    if (user) headers['x-test-user'] = user;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api' + path, {
      method, headers, body: typeof body === 'string' ? body : JSON.stringify(body)
    });
    const text = await response.text();
    if (Array.isArray(expected)) return [response.status, JSON.parse(text).error?.code];
    assert.equal(response.status, expected, method + ' ' + path + ' ' + text);
    if (expected === 204) return assert.equal(text, '');
    const result = JSON.parse(text);
    if (code) assert.deepEqual(result, { error: { code } });
    return result;
  };
}

const base = '/products';
const path = '/products/1';
const draft = { title: 'Book' };

test('owner CRUD, scoped list, filtered fields and empty deletion', async t => {
  const call = await setup(t);
  const row = await call('POST', base, 201, 'a', draft);
  assert.deepEqual(row, { id: '1', creator_id: 'a', title: 'Book', description: '',
    slug: row.slug, status: 'draft' });
  await call('POST', base, 201, 'b', draft);
  assert.deepEqual(await call('GET', base, 200, 'a'), [row]);
  assert.deepEqual(await call('GET', path, 200, 'a'), row);
  assert.deepEqual(await call('PATCH', path, 200, 'a', { title: 'New' }), { ...row, title: 'New' });
  await call('DELETE', path, 204, 'a');
  await call('GET', path, 404, 'a');
});

test('all private routes require identity and reject foreign access', async t => {
  const call = await setup(t);
  await call('POST', base, 201, 'a', draft);
  await call('POST', base, 401, null, draft, 'AUTH_REQUIRED');
  await call('GET', base + '?creator_id=a', 401);
  for (const [method, url, body] of [['GET', path], ['PATCH', path, draft], ['DELETE', path],
    ['PATCH', path + '/publish'], ['PATCH', path + '/unpublish']]) {
    await call(method, url, 401, null, body, 'AUTH_REQUIRED');
    await call(method, url, 404, 'b', body, 'PRODUCT_NOT_FOUND');
  }
});

test('reject invalid JSON, forbidden fields and oversized requests', async t => {
  const call = await setup(t);
  await call('POST', base, 201, 'a', draft);
  for (const body of ['{', {}, [], { title: ' ' }, { ...draft, creator_id: 'b' }, { status: 'published' }]) {
    await call('POST', base, 400, 'a', body, 'INVALID_INPUT');
    await call('PATCH', path, 400, 'a', body, 'INVALID_INPUT');
  }
  await call('PATCH', path + '/publish', 400, 'a', { creator_id: 'b' });
  await call('POST', base, 413, 'a', { title: 'x'.repeat(34000) }, 'BODY_TOO_LARGE');
});

test('public access follows publication and stable slug', async t => {
  const call = await setup(t);
  const { slug } = await call('POST', base, 201, 'a', draft);
  const url = '/public/products/' + slug;
  await call('GET', url, 404);
  await call('PATCH', path + '/publish', 422, 'a', undefined, 'NOT_PUBLISHABLE');
  await call('PATCH', path, 200, 'a', { description: 'Summary' });
  assert.equal((await call('PATCH', path + '/publish', 200, 'a')).status, 'published');
  await call('PATCH', path + '/publish', 409, 'a');
  await call('PATCH', path, 200, 'a', { title: 'New' });
  assert.deepEqual(await call('GET', url, 200), { title: 'New', slug });
  assert.equal((await call('PATCH', path + '/unpublish', 200, 'a')).status, 'draft');
  await call('GET', url, 404);
});

test('concurrent publication allows one conditional write', async t => {
  let release;
  const barrier = new Promise(resolve => { release = resolve; });
  let reads = 0;
  let saved = false;
  const call = await setup(t, {
    async findOwned() {
      if (++reads === 2) release();
      await barrier;
      return { id: '1', creator_id: 'a', ...draft, description: 'Summary', status: 'draft' };
    },
    updateOwned() {
      if (saved) return null;
      saved = true;
      return { id: '1', creator_id: 'a', status: 'published' };
    }
  });
  const publish = () => call('PATCH', path + '/publish', [200, 409], 'a');
  const results = await Promise.all([publish(), publish()]);
  assert.deepEqual(results.sort(), [[200, undefined], [409, 'PRODUCT_CHANGED']]);
});

test('sanitized adapter and unexpected middleware errors', async t => {
  const call = await setup(t, { insert: async () => { throw new Error('private'); } });
  await call('POST', base, 503, 'a', draft, 'PRODUCT_STORE_UNAVAILABLE');
  await call('GET', base, 500, 'error', undefined, 'INTERNAL_ERROR');
});
