"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { resolveWsUrl } from "@/shared/api/client";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type CollaborationNotification,
} from "@/lib/collaboration-api";

interface NotificationBellProps {
  collapsed?: boolean;
}

export function NotificationBell({ collapsed = false }: NotificationBellProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<CollaborationNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const data = await listNotifications();
      setNotifications(data.notifications);
      setUnreadCount(data.unread_count);
    } catch {
      // Ignore silently when unauthenticated or collaboration endpoint is unavailable
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      void load();
    }, 30_000);

    let socket: WebSocket | null = null;
    let cancelled = false;
    if (typeof window !== "undefined") {
      void resolveWsUrl("/api/collaboration/ws")
        .then((path) => {
          if (cancelled) return;
          const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
          const target = path.startsWith("ws")
            ? path
            : `${proto}//${window.location.host}${path}`;
          socket = new WebSocket(target);
          socket.onmessage = (event) => {
            try {
              const msg = JSON.parse(event.data as string) as {
                type?: string;
                data?: CollaborationNotification;
              };
              if (msg.type?.startsWith("collaboration:") && msg.data) {
                setNotifications((prev) => [
                  msg.data!,
                  ...prev.filter((n) => n.id !== msg.data!.id),
                ]);
                setUnreadCount((c) => c + 1);
              }
            } catch {
              // ignore malformed frames
            }
          };
        })
        .catch(() => {
          // WebSocket optional; 30s poll remains active
        });
    }

    return () => {
      cancelled = true;
      clearInterval(timer);
      socket?.close();
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const handleNotificationClick = async (item: CollaborationNotification) => {
    if (!item.read) {
      try {
        await markNotificationRead(item.id);
        setNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)),
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // ignore
      }
    }
    setOpen(false);
    const collabId =
      typeof item.metadata?.collaboration_id === "string"
        ? item.metadata.collaboration_id
        : "";
    router.push(
      collabId
        ? `/settings/collaboration?collab=${encodeURIComponent(collabId)}`
        : "/settings/collaboration",
    );
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          if (!open) void load();
        }}
        aria-expanded={open}
        className="dt-menu-item w-full justify-between"
        title={t("Notifications")}
        aria-label={t("Notifications")}
      >
        <span className="flex items-center gap-2.5">
          <Bell className="h-4 w-4 shrink-0" />
          {!collapsed ? (
            <span className="truncate">{t("Notifications")}</span>
          ) : null}
        </span>
        {unreadCount > 0 ? (
          <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] shadow-lg">
          <div className="flex items-center justify-between border-b border-[color-mix(in_srgb,var(--border)_60%,transparent)] px-3 py-2">
            <span className="text-[12px] font-semibold text-[var(--foreground)]">
              {t("Collaboration notifications")}
            </span>
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="flex items-center gap-1 text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                {t("Mark all as read")}
              </button>
            ) : null}
          </div>

          <div className="max-h-52 divide-y divide-[color-mix(in_srgb,var(--border)_40%,transparent)] overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="px-3 py-4 text-center text-[12px] text-[var(--muted-foreground)]">
                {t("No notifications yet.")}
              </div>
            ) : (
              [...notifications]
                .sort((a, b) => b.created_at - a.created_at)
                .map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleNotificationClick(item)}
                    className={`w-full px-3 py-2 text-left transition-colors hover:bg-[color-mix(in_srgb,var(--muted)_50%,transparent)] ${
                      item.read ? "opacity-70" : "bg-sky-500/5"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-[var(--foreground)]">
                        {item.title}
                      </span>
                      {!item.read ? (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-sky-500" />
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">
                      {item.body}
                    </p>
                  </button>
                ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
