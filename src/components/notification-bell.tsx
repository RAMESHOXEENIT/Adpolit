"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import Link from "next/link";

import { listNotifications, markRead } from "@/lib/notifications/service";

interface NotificationBellProps {
  organizationId: string;
}

export function NotificationBell({ organizationId }: NotificationBellProps) {
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  async function loadUnreadCount() {
    try {
      const notifications = await listNotifications(organizationId, {
        unreadOnly: true,
        limit: 50,
      });
      setUnreadCount(notifications.length);
    } catch {
      setUnreadCount(0);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUnreadCount();
    const interval = setInterval(loadUnreadCount, 30000); // poll every 30s
    return () => clearInterval(interval);
  }, [organizationId]);

  async function handleMarkRead() {
    try {
      const notifications = await listNotifications(organizationId, {
        unreadOnly: true,
        limit: 50,
      });
      await Promise.all(
        notifications.map((n) => markRead(organizationId, n.id))
      );
      loadUnreadCount();
    } catch {
      // ignore
    }
  }

  return (
    <Link
      href="/settings/notifications"
      onClick={handleMarkRead}
      className="relative p-2 text-muted-foreground hover:text-foreground transition-colors"
      aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
    >
      {unreadCount > 0 ? (
        <Bell className="h-5 w-5 fill-current" />
      ) : (
        <BellOff className="h-5 w-5" />
      )}
      {unreadCount > 0 && (
        <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[10px] text-white font-medium">
          {unreadCount > 9 ? "9+" : unreadCount}
        </span>
      )}
    </Link>
  );
}
