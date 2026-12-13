"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { cn } from "@/lib/utils";

type NotificationRow = {
  id: string;
  type: string;
  title: string;
  message: string;
  href?: string | null;
  read: boolean;
  createdAt: string;
};

export default function NotificationsPage() {
  const router = useRouter();
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/notifications");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load");
      setItems(data.notifications || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function markRead(id: string) {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }

  async function markAll() {
    setBusy(true);
    try {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    } finally {
      setBusy(false);
    }
  }

  async function openItem(n: NotificationRow) {
    if (!n.read) await markRead(n.id);
    if (n.href) router.push(n.href);
  }

  const unread = items.filter((n) => !n.read).length;

  return (
    <div>
      <PageHeader
        title="Notification centre"
        description={unread ? `${unread} unread` : "You're all caught up"}
        actions={
          <button className="btn-secondary" disabled={busy || unread === 0} onClick={() => void markAll()}>
            {busy ? "Marking..." : "Mark all read"}
          </button>
        }
      />

      {error && (
        <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      )}

      <div className="card">
        {loading ? (
          <div className="px-5 py-8 text-sm text-slate-500">Loading…</div>
        ) : items.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-slate-500">
            No notifications yet.{" "}
            <Link href="/dashboard" className="font-semibold text-teal-700">
              Back to overview
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {items.map((n) => (
              <li
                key={n.id}
                className={cn(
                  "flex items-start justify-between gap-3 px-5 py-4 transition hover:bg-teal-50/60",
                  !n.read && "bg-teal-50/40"
                )}
              >
                <button
                  type="button"
                  onClick={() => void openItem(n)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-2">
                    {!n.read && (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-teal-600" aria-hidden />
                    )}
                    <span className={cn("truncate text-sm", !n.read ? "font-semibold" : "font-medium")}>
                      {n.title}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {new Date(n.createdAt).toLocaleString()}
                    {n.href ? ` · ${n.href}` : ""}
                  </p>
                </button>
                {!n.read && (
                  <button
                    type="button"
                    className="shrink-0 text-[11px] font-semibold text-teal-700 hover:underline"
                    onClick={() => void markRead(n.id)}
                  >
                    Mark read
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
