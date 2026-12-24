import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { notificationApi, type Notice } from "@/lib/notifications";

const initial = {
  page: 1, rows: [] as Notice[], recent: [] as Notice[],
  count: null as number | null, busy: true, error: "",
};

export function useNotifications(history: boolean) {
  const router = useRouter();
  const [state, set] = useState(initial);
  const active = useRef<AbortController | null>(null);
  const account = useRef<string | undefined>(undefined);
  const page = useRef(1);
  const writing = useRef(false);
  const listing = useRef(history);

  const reset = useCallback(() => {
    active.current?.abort();
    active.current = null;
    writing.current = false;
    account.current = undefined;
    page.current = 1;
    set(initial);
  }, []);

  // One current refresh per account. A write owns the refresh until reconciliation ends.
  const refresh = useCallback(async (target = page.current, mutation?: string) => {
    if (writing.current) return;
    active.current?.abort();
    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    writing.current = Boolean(mutation);
    set(old => ({ ...old, busy: true, error: "" }));
    let saved = false;
    try {
      const { data: { session }, error } = await createClient().auth.getSession();
      if (signal.aborted) return;
      if (error || !session?.access_token || (account.current && account.current !== session.user.id)) {
        throw Error("AUTH_REQUIRED");
      }
      account.current = session.user.id;
      const api = notificationApi(session.access_token, signal);
      if (mutation) {
        if (mutation === "all") {
          await api.readAll();
        } else {
          const receipt = await api.read(mutation);
          if (signal.aborted) return;
          const apply = (item: Notice) => item.id === receipt.id ? { ...item, ...receipt } : item;
          set(old => ({ ...old, rows: old.rows.map(apply), recent: old.recent.map(apply) }));
        }
        if (signal.aborted) return;
        saved = true;
      }
      const rows = listing.current ? (await api.history(target)).notifications : [];
      if (signal.aborted) return;
      const recent = target === 1 ? rows : (await api.history(1)).notifications;
      const { unread_count } = await api.count();
      if (signal.aborted) return;
      page.current = target;
      set({ rows, recent, count: unread_count, page: target, busy: false, error: "" });
    } catch (error) {
      if (signal.aborted) return;
      if (error instanceof Error && error.message === "AUTH_REQUIRED") {
        reset();
        router.replace("/login");
        router.refresh();
        return;
      }
      const message = saved ? "Saved, but the list could not refresh." :
        mutation ? "Could not confirm the change. Refresh to check." : "Could not load notifications.";
      set(old => ({ ...(saved ? initial : old), page: old.page, count: null, busy: false, error: message }));
    } finally {
      if (active.current === controller) {
        active.current = null;
        writing.current = false;
      }
    }
  }, [reset, router]);

  useEffect(() => {
    const { data: { subscription } } = createClient().auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || (account.current && session?.user.id !== account.current)) {
        reset();
        if (!session) router.replace("/login");
        else {
          account.current = session.user.id;
          queueMicrotask(() => { if (account.current === session.user.id) void refresh(); });
        }
        router.refresh();
        return;
      }
      if (session) account.current = session.user.id;
    });
    const start = window.setTimeout(() => void refresh(), 0);
    function visible() {
      if (!document.hidden && !active.current) void refresh();
    }
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearTimeout(start);
      document.removeEventListener("visibilitychange", visible);
      subscription.unsubscribe();
      reset();
    };
  }, [refresh, reset, router]);

  function openPanel() {
    const alreadyLoadingList = listing.current && active.current;
    listing.current = true;
    if (!alreadyLoadingList) void refresh();
  }

  return { ...state, refresh, openPanel };
}
