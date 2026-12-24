import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { notificationCreator } from '../src/notificationCreator.js';

// Node's test runner isolates this file. Only the local Express listener uses a socket.
test('typed dashboard client → registered routes → Supabase SDK with simulated transport', async t => {
  const user = 'c4b6906b-d6be-4676-a945-b8af3de39aba';
  const id = '6298b856-6322-45e5-9cf3-3005a2373491';
  const stamp = '2026-12-24T11:00:00Z';
  const origin = 'http://127.0.0.1:59997';
  process.env.SUPABASE_URL = origin;
  process.env.SUPABASE_PUBLISHABLE_KEY = 'local-public-fixture';
  const token = 'local-user-fixture';
  const writerKey = 'local-writer-fixture';
  const nativeFetch = globalThis.fetch;
  let read = false;
  let inserted;
  let verified = 0;
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const request = new Request(url, init);
    const { origin: host, pathname, searchParams } = new URL(request.url);
    if (host === process.env.NEXT_PUBLIC_API_URL) return nativeFetch(request);
    assert.equal(host, origin);
    calls.push(request.method + ' ' + pathname);
    if (request.method === 'POST' && pathname === '/rest/v1/notifications') {
      assert.equal(request.headers.get('authorization'), 'Bearer ' + writerKey);
      inserted = await request.json();
      return new Response(null, { status: 201 });
    }
    assert.equal(request.headers.get('authorization'), 'Bearer ' + token);
    assert.equal(request.headers.get('apikey'), 'local-public-fixture');
    if (pathname === '/auth/v1/user') {
      verified++;
      return Response.json({ id: user, role: 'authenticated' });
    }
    if (pathname === '/rest/v1/notifications') {
      assert.equal(searchParams.get('user_id'), 'eq.' + user);
      if (request.method === 'HEAD') {
        assert.equal(searchParams.get('is_read'), 'eq.false');
        assert.match(request.headers.get('prefer'), /count=exact/);
        return new Response(null, { headers: { 'content-range': read ? '*/0' : '0-0/1' } });
      }
      assert.equal(searchParams.get('order'), 'created_at.desc,id.desc');
      assert.equal(searchParams.get('limit'), '20');
      assert.ok(!searchParams.get('select').includes('metadata'));
      return Response.json([{ id, user_id: user, is_read: read, read_at: read ? stamp : null,
        title: 'Example', message: 'Test', category: 'account', created_at: stamp }]);
    }
    if (pathname === '/rest/v1/rpc/read_notification') {
      assert.deepEqual(await request.json(), { notification_id: id });
      read = true;
      return Response.json(stamp);
    }
    assert.equal(pathname, '/rest/v1/rpc/read_all_notifications');
    assert.deepEqual(await request.json(), {});
    const changed = read ? 0 : 1;
    read = true;
    return Response.json(changed);
  });

  const listen = express.application.listen;
  let server;
  t.mock.method(express.application, 'listen', function () {
    server = listen.call(this, 0, '127.0.0.1');
    return server;
  });
  await import('../src/server.js');
  t.after(() => new Promise(resolve => server.close(resolve)));
  if (!server.listening) await once(server, 'listening');
  process.env.NEXT_PUBLIC_API_URL = 'http://127.0.0.1:' + server.address().port;
  const { notificationApi } = await import('../../frontend/lib/notifications.ts');
  const api = notificationApi(token, new AbortController().signal);
  assert.deepEqual(await (await fetch(process.env.NEXT_PUBLIC_API_URL + '/health')).json(), { status: 'ok' });
  assert.equal((await fetch(process.env.NEXT_PUBLIC_API_URL + '/api/notifications')).status, 401);
  assert.equal(calls.length, 0);
  const page = await api.history(1);
  assert.equal(page.notifications[0].id, id);
  assert.equal(page.notifications[0].user_id, undefined);
  assert.equal((await api.count()).unread_count, 1);
  assert.deepEqual(await api.read(id), { id, is_read: true, read_at: stamp });
  assert.equal((await api.read(id)).read_at, stamp);
  assert.equal((await api.count()).unread_count, 0);
  assert.deepEqual(await api.readAll(), { updated: 0 });
  assert.equal(verified, 6);
  const writer = createClient(origin, writerKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
  const result = await notificationCreator(writer)({
    userId: user, title: 'Example', message: 'Test', category: 'account'
  });
  assert.deepEqual(result, { created: true });
  assert.deepEqual(inserted, { user_id: user, title: 'Example', message: 'Test', category: 'account', metadata: null });
});
