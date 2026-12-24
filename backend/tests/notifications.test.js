import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { createNotificationRouter } from '../src/notificationRouter.js';
import { notificationCreator } from '../src/notificationCreator.js';

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const a = id(1), b = id(2);
const stamp = '2026-12-24T10:00:00Z';

function client(rows, owner) {
  return {
    from(table) {
      assert.equal(table, 'notifications');
      let found = rows.slice();
      const query = {
        select(fields, options) {
          assert.ok(!fields.includes('metadata'));
          if (options) assert.deepEqual(options, { count: 'exact', head: true });
          return query;
        },
        eq(key, value) {
          found = found.filter(row => row[key] === value);
          return query;
        },
        get count() { return found.length; },
        order(key, options) {
          assert.equal(options.ascending, false);
          found.sort((x,y) => y[key].localeCompare(x[key]));
          return query;
        },
        range(start, end) { return { data: found.slice(start, end + 1) }; }
      };
      return query;
    },
    rpc(name, params) {
      const mine = rows.filter(row => row.user_id === owner);
      if (name === 'read_notification') {
        assert.deepEqual(Object.keys(params), ['notification_id']);
        const row = mine.find(r => r.id === params.notification_id);
        if (!row) return { data: null };
        row.read_at ??= stamp;
        row.is_read = true;
        return { data: row.read_at };
      }
      assert.equal(name, 'read_all_notifications');
      assert.equal(params, undefined);
      const unread = mine.filter(r => !r.is_read);
      unread.forEach(r => Object.assign(r, { is_read: true, read_at: stamp }));
      return { data: unread.length };
    }
  };
}

async function setup(t) {
  const rows = [1,2,3].map(n => ({
    id: id(n), user_id: n === 3 ? b : a, title: 'Title', message: 'Message',
    category: 'account', metadata: { hidden: true }, created_at: stamp, read_at: null, is_read: false
  }));
  function authenticate(req, res, next) {
    const owner = req.get('x-test-user');
    if (!owner) return res.status(401).json({ error: { code: 'AUTH_REQUIRED' } });
    req.user = { id: owner };
    req.supabase = owner === id(9) ? {
      from() { throw Error('private details'); },
      rpc() { return { error: 'private details' }; }
    } : client(rows, owner);
    next();
  }
  const app = express();
  app.use('/api/notifications', createNotificationRouter({ authenticate }));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  return async (method, path, status, user = a, body) => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/notifications' + path,
      { method, headers: user ? { 'x-test-user': user } : {}, body });
    assert.equal(response.status, status);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return response.json();
  };
}

test('all routes require auth and clients cannot insert or set fields', async t => {
  const call = await setup(t);
  for (const [method, path] of [['GET',''], ['GET','/unread-count'], ['PATCH','/read-all'], ['PATCH','/' + a + '/read']]) {
    await call(method, path, 401, null);
  }
  await call('POST', '', 404);
  await call('PATCH', '/read-all', 400, a, '{"user_id":"other"}');
  await call('PATCH', '/' + a + '/read', 400, a, '{"read_at":"bad"}');
});

test('history pagination, recipient scope, exact counts and private projections', async t => {
  const call = await setup(t);
  const result = await call('GET', '?limit=1&page=2', 200);
  assert.deepEqual(result.notifications.map(r => r.id), [a]);
  assert.deepEqual(Object.keys(result.notifications[0]).sort(),
    ['category','created_at','id','is_read','message','read_at','title']);
  assert.deepEqual((await call('GET', '', 200, b)).notifications.map(r => r.id), [id(3)]);
  assert.deepEqual(await call('GET', '/unread-count', 200), { unread_count: 2 });
  assert.deepEqual(await call('GET', '', 200, id(8)), { notifications: [], page: 1, limit: 20 });
  assert.equal((await call('GET', '/unread-count', 200, id(8))).unread_count, 0);
});

test('read one and all are idempotent and foreign or missing IDs look alike', async t => {
  const call = await setup(t);
  const read = key => '/' + key + '/read';
  assert.deepEqual(await call('PATCH', read(id(3)), 404), await call('PATCH', read(id(7)), 404));
  const first = await call('PATCH', read(a), 200);
  assert.deepEqual(first, { id: a, is_read: true, read_at: stamp });
  assert.deepEqual(await call('PATCH', read(a), 200), first);
  assert.equal((await call('GET', '/unread-count', 200)).unread_count, 1);
  assert.deepEqual(await call('PATCH', '/read-all', 200), { updated: 1 });
  assert.deepEqual(await call('PATCH', '/read-all', 200), { updated: 0 });
  assert.equal((await call('GET', '/unread-count', 200)).unread_count, 0);
  assert.equal((await call('GET', '/unread-count', 200, b)).unread_count, 1);
});

test('reject malformed inputs and sanitize repository errors', async t => {
  const call = await setup(t);
  for (const q of ['limit=101','limit=-1','page=0','page=1.5','limit=1&limit=2','user_id=x','page=10001']) {
    await call('GET', '?' + q, 400);
  }
  await call('PATCH', '/bad/read', 400);
  for (const [method,path] of [['GET',''],['PATCH','/read-all']]) {
    assert.deepEqual(await call(method, path, 503, id(9)), { error: { code: 'NOTIFICATIONS_UNAVAILABLE' } });
  }
});

test('trusted writer validates categories, recipient, metadata and permitted columns', async () => {
  const writes = [];
  const create = notificationCreator({ from: () => ({ insert: row => { writes.push(row); return { error: null }; } }) });
  const input = { userId: a, title: ' Paid ', message: 'Received', category: 'payment', metadata: { event_id: 'x' } };
  for (const patch of [{ category:'bad' }, { userId:'bad' }, { title:' ' }, { message:'' },
    { metadata:[] }, { metadata:{ deep:{} } }, { is_read:true }, { created_at:stamp }]) {
    await assert.rejects(create({ ...input, ...patch }), { code:'INVALID_INPUT' });
  }
  assert.deepEqual(await create(input), { created:true });
  assert.deepEqual(writes, [{ user_id:a, title:'Paid', message:'Received', category:'payment', metadata:input.metadata }]);
  await assert.rejects(notificationCreator({})(input), { code:'NOTIFICATIONS_UNAVAILABLE' });
});
