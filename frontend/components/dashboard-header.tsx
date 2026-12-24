"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Bell, Check, CheckCheck, ChevronLeft, ChevronRight,
  CircleUserRound, HandCoins, Inbox, Megaphone, Package, Store, Wallet, X } from "lucide-react";
import LogoutButton from "@/components/logout-button";
import { pageSize, type Notice } from "@/lib/notifications";
import { useNotifications } from "./use-notifications";

const categories = {
  account: ["Account", CircleUserRound], product: ["Product", Package],
  marketplace: ["Marketplace", Store], payment: ["Payment", Wallet],
  commission: ["Commission", HandCoins], platform_announcement: ["Announcement", Megaphone],
} as const;

const action = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-bold hover:bg-[#edf4d2] focus-visible:outline-[#526620] disabled:cursor-default disabled:opacity-50";
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
type Feed = ReturnType<typeof useNotifications>;

function Row({ item, feed }: { item: Notice; feed: Feed }) {
  const [label, Icon] = categories[item.category] ?? ["Notification", Bell];
  return (
    <li className={`flex gap-3 px-4 py-5 sm:px-6 ${item.is_read ? "bg-white" : "bg-[#f8fbe9]"}`}>
      <span className={`grid size-10 shrink-0 place-items-center rounded-full ${item.is_read ? "bg-[#F7F5EF]" : "bg-[#D7F36A]"}`}>
        <Icon size={19} aria-hidden />
      </span>
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
          <span className="font-bold">{label}</span>
          <time dateTime={item.created_at}>{date.format(new Date(item.created_at))}</time>
        </div>
        <h3 className="mt-1.5 font-bold leading-snug">{item.title}</h3>
        <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-600">{item.message}</p>
        {item.is_read ? (
          <span className="mt-2 inline-flex items-center gap-1 text-xs text-slate-600"><Check size={14} />Read</span>
        ) : (
          <div className="mt-1 flex flex-wrap items-center gap-x-2">
            <span className="text-xs font-bold text-[#465817]">● Unread</span>
            <button className={action} disabled={feed.busy} aria-label={`Mark as read: ${item.title}`}
              onClick={() => feed.refresh(feed.page, item.id)}>Mark as read</button>
          </div>
        )}
      </div>
    </li>
  );
}

function List({ feed, compact = false }: { feed: Feed; compact?: boolean }) {
  const rows = compact ? feed.recent.slice(0, 5) : feed.rows;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-1 border-b border-[#E7E5DD] px-4 py-2 sm:px-6">
        <span aria-live="polite" className="text-sm font-semibold text-slate-600">
          {feed.count === null ? "Inbox" : `${feed.count} unread`}
        </span>
        <button className={action} disabled={!feed.count || feed.busy}
          onClick={() => feed.refresh(feed.page, "all")}><CheckCheck size={17} />Mark all as read</button>
      </div>
      <div className={compact ? "min-h-0 overflow-y-auto overscroll-contain" : ""}>
        {feed.busy && <p role="status" className="p-4 text-center text-sm text-slate-600">Loading notifications…</p>}
        {feed.error && <div role="alert" className="px-5 py-3 text-sm text-red-800">
          {feed.error} <button className={action} onClick={() => feed.refresh()}>Retry</button>
        </div>}
        {!feed.busy && !feed.error && !rows.length &&
          <div className="px-6 py-12 text-center">
            <Inbox className="mx-auto mb-3" size={30} />
            <p className="font-bold">{!compact && feed.page > 1 ? "No more notifications" : "No notifications yet"}</p>
            <p className="mt-1 text-sm text-slate-600">New updates will appear here.</p>
          </div>}
        <ul className="divide-y divide-[#E7E5DD]">
          {rows.map(item => <Row key={item.id} item={item} feed={feed} />)}
        </ul>
      </div>
    </>
  );
}

function NotificationBell({ feed }: { feed: Feed }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const bell = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    close.current?.focus({ preventScroll: true });
    function outside(event: Event) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        bell.current?.focus();
      }
    }
    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("keydown", escape);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);

  function dismiss() {
    setOpen(false);
    bell.current?.focus();
  }
  const count = feed.count;
  return (
    <div ref={root} className="relative">
      <button ref={bell} aria-expanded={open} aria-controls={open ? id : undefined}
        aria-label={count === null ? "Notifications" : `Notifications, ${count} unread`}
        className="relative grid size-11 place-items-center rounded-full border border-[#E7E5DD] hover:bg-[#F7F5EF] focus-visible:outline-[#526620]"
        onClick={() => {
          if (!open) feed.openPanel();
          setOpen(!open);
        }}>
        <Bell size={21} aria-hidden />
        {!!count && <span aria-hidden className="absolute -right-1 -top-1 min-w-5 rounded-full bg-[#D7F36A] px-1 text-[11px] font-extrabold leading-5 ring-2 ring-white">
          {count > 99 ? "99+" : count}
        </span>}
      </button>
      {open && <section id={id} aria-label="Recent notifications"
        className="fixed inset-x-3 top-20 z-50 flex max-h-[calc(100dvh-6rem)] flex-col overflow-hidden rounded-3xl border border-[#E7E5DD] bg-white shadow-xl sm:absolute sm:inset-x-auto sm:-right-12 sm:top-14 sm:w-[25rem] [&>div:first-child]:shrink-0">
        <div className="flex items-center justify-between px-5 pt-3">
          <h2 className="text-xl font-black tracking-tight">Notifications</h2>
          <button ref={close} className={action} onClick={dismiss} aria-label="Close notifications"><X size={19} /></button>
        </div>
        <List feed={feed} compact />
        <Link href="/dashboard/notifications" onClick={dismiss}
          className="flex shrink-0 items-center justify-center gap-2 border-t border-[#E7E5DD] py-4 text-sm font-bold hover:bg-[#F7F5EF]">
          View all notifications <ArrowRight size={16} />
        </Link>
      </section>}
    </div>
  );
}

export default function DashboardHeader({ history = false }: { history?: boolean }) {
  const feed = useNotifications(history);
  return (
    <>
      <header className="border-b border-[#E7E5DD] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-5 sm:px-5">
          <Link href="/" className="text-sm font-black leading-tight tracking-tight text-[#101B32] sm:text-xl">
            BEARILLY<span className="text-[#86A92B]">.</span> CREATORS
          </Link>
          <div className="flex shrink-0 items-center gap-2 whitespace-nowrap sm:gap-4">
            <NotificationBell feed={feed} />
            <LogoutButton />
          </div>
        </div>
      </header>
      {history && <section className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
        <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-bold hover:underline">
          <ArrowLeft size={16} />Back to dashboard
        </Link>
        <h1 className="mt-6 text-3xl font-black tracking-tight sm:text-4xl">Notifications</h1>
        <p className="mt-2 text-slate-600">Updates about your account, products and earnings.</p>
        <div className="mt-7 overflow-hidden rounded-3xl border border-[#E7E5DD] bg-white shadow-sm">
          <List feed={feed} />
          {(feed.page > 1 || feed.rows.length === pageSize) &&
            <nav aria-label="Notification pages" className="flex items-center justify-between border-t border-[#E7E5DD] p-3 text-sm">
              <button className={action} disabled={feed.busy || feed.page === 1}
                onClick={() => feed.refresh(feed.page - 1)}><ChevronLeft size={16} />Previous</button>
              <span aria-live="polite">Page {feed.page}</span>
              <button className={action} disabled={feed.busy || feed.rows.length < pageSize || feed.page >= 10000}
                onClick={() => feed.refresh(feed.page + 1)}>Next<ChevronRight size={16} /></button>
            </nav>}
        </div>
      </section>}
    </>
  );
}
