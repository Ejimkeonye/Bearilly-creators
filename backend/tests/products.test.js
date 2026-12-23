import test from 'node:test';
import assert from 'node:assert/strict';
import { createProductService, ProductError } from '../src/products.js';

const valid = { title: 'Café Guide!', description: 'Summary' };

function fixture(overrides = {}) {
  let row;
  const service = createProductService({
    insert: data => row = { ...data, id: 'p', content: 'private', file_url: 'secret' },
    // Deliberately return unfiltered results to exercise service checks.
    findOwned: () => row,
    listOwned: () => row ? [row] : [],
    findPublished: () => row,
    updateOwned(owner, id, status, changes) {
      assert.deepEqual([owner, id, status], [row.creator_id, row.id, row.status]);
      return row = { ...row, ...changes };
    },
    deleteOwned(owner, id, status) {
      assert.deepEqual([owner, id, status], [row.creator_id, row.id, row.status]);
      row = undefined;
      return true;
    },
    ...overrides
  });
  return service;
}

const rejects = (promise, status) => assert.rejects(promise,
  error => error instanceof ProductError && error.status === status);

test('trimmed title creates an owned draft and supports listing and deletion', async () => {
  const s = fixture();
  const row = await s.create('a', { title: ' Book ' });
  assert.deepEqual([row.title, row.creator_id, row.status, row.description], ['Book', 'a', 'draft', '']);
  assert.deepEqual(await s.list('a'), [row]);
  await s.remove('a', 'p');
  await rejects(s.get('a', 'p'), 404);
});

test('invalid inputs and protected fields fail on create and patch', async () => {
  const s = fixture();
  await s.create('a', valid);
  for (const input of [null, [], {}, true, { title: ' ' }, { title: 1 },
    { title: 'x'.repeat(151) }, { description: 1 }, { description: 'x'.repeat(2001) },
    ...['creator_id', 'slug', 'status', 'id', 'content', 'file_url'].map(key => ({ ...valid, [key]: 'x' }))]) {
    await rejects(s.create('a', input), 400);
    await rejects(s.update('a', 'p', input), 400);
  }
  await rejects(s.create('a', { description: 'only' }), 400);
});

test('missing identity and foreign ownership fail across private operations', async () => {
  const s = fixture();
  await s.create('a', valid);
  await rejects(s.create(null, valid), 401);
  for (const method of ['list', 'get', 'update', 'remove', 'publish', 'unpublish']) {
    await rejects(s[method](null, 'p', valid), 401);
    await rejects(s[method]('b', 'p', valid), 404);
  }
  assert.equal((await s.get('a', 'p')).status, 'draft');
});

test('publication rules, public allowlist and draft privacy', async () => {
  const s = fixture();
  const { slug } = await s.create('a', { title: 'Book' });
  await rejects(s.getPublic(slug), 404);
  await rejects(s.unpublish('a', 'p'), 409);
  await rejects(s.publish('a', 'p'), 422);
  await s.update('a', 'p', { description: 'Summary' });
  assert.equal((await s.publish('a', 'p')).status, 'published');
  await rejects(s.publish('a', 'p'), 409);
  await rejects(s.update('a', 'p', { description: ' ' }), 422);
  assert.deepEqual(await s.getPublic(slug), { title: 'Book', slug });
  await rejects(s.getPublic('wrong'), 404);
  assert.equal((await s.unpublish('a', 'p')).status, 'draft');
  await rejects(s.getPublic(slug), 404);
});

test('unique URL-friendly slugs survive renames and support non-Latin titles', async () => {
  const s = fixture();
  const { slug } = await s.create('a', valid);
  assert.match(slug, /^cafe-guide-[a-f0-9-]+$/);
  assert.equal((await s.update('a', 'p', { title: 'New' })).slug, slug);
  assert.notEqual((await s.create('a', valid)).slug, slug);
  assert.match((await s.create('a', { title: '書' })).slug, /^product-/);
});

test('conditional write failure reports conflict', async () => {
  const s = fixture({ updateOwned: () => null });
  await s.create('a', valid);
  await rejects(s.publish('a', 'p'), 409);
});

test('repository failures are sanitized', async () => {
  const broken = async () => { throw new Error('internal details'); };
  const s = fixture({ insert: broken, findPublished: broken });
  for (const call of [() => s.create('a', valid), () => s.getPublic('slug')]) {
    await assert.rejects(call(), { status: 503, message: 'PRODUCT_STORE_UNAVAILABLE' });
  }
});
