import { useCallback, useEffect, useState } from 'react';
import type { ServerNotification } from '../types';
import { apiService } from '../services/api';
import { createPollScheduler } from '../utils/pollScheduler';

interface NotificationCache {
  userId: string;
  notifications: ServerNotification[];
  unreadCount: number;
  at: number;
}

const CACHE_TTL_MS = 15_000;
const POLL_INTERVAL_MS = 30_000;
const POLL_HIDDEN_INTERVAL_MS = 90_000;

// One cache + one ref-counted poller for the whole app. The bell fetches only
// unread rows: read state lives server-side, so it follows the user to any
// device instead of a browser-local feed.
let cache: NotificationCache | null = null;
let lastSerialized: string | null = null;
let inflight: { userId: string; promise: Promise<void> } | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function currentUserId(): string | null {
  return cache?.userId ?? null;
}

async function loadNotifications(userId: string, force = false): Promise<void> {
  if (!userId) return;
  if (!force && cache && cache.userId === userId && Date.now() - cache.at < CACHE_TTL_MS) {
    return;
  }
  if (inflight && inflight.userId === userId) return inflight.promise;

  let promise: Promise<void>;
  promise = (async () => {
    const result = await apiService.getNotifications({ limit: 100, unreadOnly: true });
    const notifications = Array.isArray(result?.notifications) ? result.notifications : [];
    const unreadCount = Number.isFinite(result?.unreadCount)
      ? result.unreadCount
      : notifications.length;

    // Never let a late response for a previous session overwrite the next
    // user's cache (logout/login can race a poll).
    if (cache && cache.userId !== userId) return;

    const serialized = JSON.stringify(notifications);
    if (cache?.userId === userId && serialized === lastSerialized) {
      cache.at = Date.now();
      cache.unreadCount = unreadCount;
      return;
    }

    cache = { userId, notifications, unreadCount, at: Date.now() };
    lastSerialized = serialized;
    notify();
  })().finally(() => {
    if (inflight?.promise === promise) inflight = null;
  });

  inflight = { userId, promise };
  await promise;
}

const poller = createPollScheduler(
  () => {
    const userId = currentUserId();
    return userId ? loadNotifications(userId, true) : Promise.resolve();
  },
  { intervalMs: POLL_INTERVAL_MS, hiddenIntervalMs: POLL_HIDDEN_INTERVAL_MS, immediate: false }
);

export function useServerNotifications(userId: string | undefined) {
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!userId) return;

    // A different account must never briefly see the previous user's rows.
    if (cache && cache.userId !== userId) {
      cache = null;
      lastSerialized = null;
    }

    const rerender = () => setTick((n) => n + 1);
    listeners.add(rerender);
    poller.start();
    loadNotifications(userId).catch(() => {}).finally(rerender);

    return () => {
      listeners.delete(rerender);
      poller.stop();
    };
  }, [userId]);

  const notifications = cache && cache.userId === userId ? cache.notifications : [];
  const unreadCount = cache && cache.userId === userId ? cache.unreadCount : 0;

  const markRead = useCallback(async (id: string) => {
    if (!userId) return;
    if (cache && cache.userId === userId) {
      cache = {
        ...cache,
        notifications: cache.notifications.filter((notification) => notification.id !== id),
        unreadCount: Math.max(0, cache.unreadCount - 1),
      };
      notify();
    }
    try {
      await apiService.markNotificationRead(id);
    } catch {
      await loadNotifications(userId, true).catch(() => {});
    }
  }, [userId]);

  const markAllRead = useCallback(async () => {
    if (!userId) return;
    if (cache && cache.userId === userId) {
      cache = { ...cache, notifications: [], unreadCount: 0 };
      notify();
    }
    try {
      await apiService.markAllNotificationsRead();
    } catch {
      await loadNotifications(userId, true).catch(() => {});
    }
  }, [userId]);

  const refresh = useCallback(async () => {
    if (!userId) return;
    await loadNotifications(userId, true).catch(() => {});
  }, [userId]);

  return {
    notifications,
    unreadCount,
    loading: !cache || cache.userId !== userId,
    markRead,
    markAllRead,
    refresh,
  };
}
