import test from "node:test";
import assert from "node:assert/strict";
import { notificationApi } from "../lib/notifications.ts";

process.env.NEXT_PUBLIC_API_URL = "http://localhost:4000/";

test("notification contracts send a bearer token without a recipient or body", async t => {
  const calls = [];
  const rows = { notifications: [], page: 2, limit: 20 };
  const receipt = { id: "test-id", is_read: true, read_at: "2026-12-24T10:00:00Z" };
  const replies = [rows, { unread_count: 101 }, receipt, { updated: 2 }];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.headers.Authorization, "Bearer fixture");
    assert.equal(options.cache, "no-store");
    assert.equal(options.redirect, "error");
    assert.equal(options.body, undefined);
    calls.push([options.method, new URL(url).pathname + new URL(url).search]);
    return Response.json(replies.shift());
  });
  const api = notificationApi("fixture", new AbortController().signal);
  assert.deepEqual(await api.history(2), rows);
  assert.equal((await api.count()).unread_count, 101);
  assert.deepEqual(await api.read(receipt.id), receipt);
  assert.deepEqual(await api.readAll(), { updated: 2 });
  assert.deepEqual(calls, [
    ["GET", "/api/notifications?page=2&limit=20"],
    ["GET", "/api/notifications/unread-count"],
    ["PATCH", "/api/notifications/test-id/read"],
    ["PATCH", "/api/notifications/read-all"],
  ]);
});

test("expired credentials and failed writes reject without exposing error bodies", async t => {
  const api = notificationApi("fixture", new AbortController().signal);
  let status = 401;
  t.mock.method(globalThis, "fetch", async () => new Response("private", { status }));
  await assert.rejects(api.count(), { message: "AUTH_REQUIRED" });
  status = 503;
  await assert.rejects(api.read("test-id"), { message: "UNAVAILABLE" });
  await assert.rejects(api.readAll(), { message: "UNAVAILABLE" });
});

test("invalidated sessions abort in-flight requests", async t => {
  const controller = new AbortController();
  t.mock.method(globalThis, "fetch", (_, { signal }) => new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  }));
  const pending = notificationApi("fixture", controller.signal).history(1);
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
});
