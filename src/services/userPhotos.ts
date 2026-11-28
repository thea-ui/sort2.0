import { apiService } from './api';

/**
 * Client-side cache for EnrollPro portrait URLs.
 *
 * Signed URLs live for 10 minutes; SORT caches them for 8 so avatars refresh
 * before expiry. A deferred queue collapses a roster/leaderboard render into a
 * single `/api/media/users/photos` request.
 */

const PHOTO_CACHE_TTL_MS = 8 * 60 * 1000;
const PHOTO_RETRY_TTL_MS = 60 * 1000;
const PHOTO_REFRESH_INTERVAL_MS = 60 * 1000;
const MAX_BATCH_SIZE = 200;

interface CachedPhoto {
  url: string | null;
  expiresAt: number;
}

const cache = new Map<string, CachedPhoto>();
const pending = new Set<string>();
const inFlight = new Set<string>();
const listeners = new Set<() => void>();
let flushScheduled = false;

function isFresh(entry: CachedPhoto | undefined): entry is CachedPhoto {
  return !!entry && entry.expiresAt > Date.now();
}

/** Cache no longer than the signed URL's own usable lifetime. */
function photoCacheDeadline(expiresAt: string | null | undefined): number {
  const hardStop = Date.now() + PHOTO_CACHE_TTL_MS;
  const parsed = expiresAt ? Date.parse(expiresAt) : NaN;
  return Number.isFinite(parsed) ? Math.min(hardStop, parsed - PHOTO_RETRY_TTL_MS) : hardStop;
}

export function getCachedUserPhoto(userId: string | null | undefined): string | null {
  if (!userId) return null;
  const entry = cache.get(userId);
  return isFresh(entry) ? entry.url : null;
}

export function subscribeUserPhotos(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify(): void {
  for (const listener of listeners) listener();
}

export function clearUserPhotoCache(): void {
  cache.clear();
  pending.clear();
  notify();
}

function scheduleFlush(): void {
  if (flushScheduled) return;
  flushScheduled = true;
  setTimeout(() => {
    flushScheduled = false;
    void flushPending();
  }, 0);
}

async function flushPending(): Promise<void> {
  const userIds = [...pending].filter((id) => !inFlight.has(id) && !isFresh(cache.get(id)));
  pending.clear();
  if (userIds.length === 0) return;

  const batch = userIds.slice(0, MAX_BATCH_SIZE);
  for (const id of batch) inFlight.add(id);

  try {
    const response = await apiService.getUserPhotos(batch);
    const received = new Set<string>();

    for (const item of response.items ?? []) {
      if (!item || typeof item.userId !== 'string') continue;
      const expiresAt = item.signedUrl
        ? photoCacheDeadline(item.expiresAt)
        : Date.now() + PHOTO_CACHE_TTL_MS;
      cache.set(item.userId, { url: item.signedUrl ?? null, expiresAt });
      received.add(item.userId);
    }

    // The server always echoes every requested id; treat omissions as "no photo".
    for (const id of batch) {
      if (!received.has(id)) {
        cache.set(id, { url: null, expiresAt: Date.now() + PHOTO_CACHE_TTL_MS });
      }
    }
    notify();
  } catch {
    // Never cache a transport failure as "no photo" for long; retry after 60s.
    const retryAt = Date.now() + PHOTO_RETRY_TTL_MS;
    for (const id of batch) {
      if (!isFresh(cache.get(id))) cache.set(id, { url: null, expiresAt: retryAt });
    }
    notify();
  } finally {
    for (const id of batch) inFlight.delete(id);
    for (const id of userIds.slice(MAX_BATCH_SIZE)) pending.add(id);
    if (pending.size > 0) scheduleFlush();
  }
}

function hasAuthSession(): boolean {
  try {
    return !!sessionStorage.getItem('sortv2_token');
  } catch {
    return false;
  }
}

/** Queue a user id for the next batched portrait lookup. */
export function requestUserPhoto(userId?: string | null): void {
  if (!userId || !hasAuthSession() || inFlight.has(userId) || isFresh(cache.get(userId))) return;
  pending.add(userId);
  scheduleFlush();
}

/** Fetch the signed-in user's portrait through the single-photo endpoint. */
export function requestMyPhoto(userId?: string | null): void {
  if (!userId || !hasAuthSession() || inFlight.has(userId) || isFresh(cache.get(userId))) return;
  inFlight.add(userId);

  apiService
    .getMyPhoto()
    .then((data) => {
      cache.set(userId, {
        url: data.signedUrl,
        expiresAt: photoCacheDeadline(data.expiresAt),
      });
      notify();
    })
    .catch((error: { status?: number } | null) => {
      if (isFresh(cache.get(userId))) return;
      // A 404 is authoritative ("no photo"): keep the fallback for the normal
      // cache window. Transport/unavailable errors retry after a minute.
      const expiresAt =
        error?.status === 404
          ? Date.now() + PHOTO_CACHE_TTL_MS
          : Date.now() + PHOTO_RETRY_TTL_MS;
      cache.set(userId, { url: null, expiresAt });
      notify();
    })
    .finally(() => {
      inFlight.delete(userId);
    });
}

export { PHOTO_REFRESH_INTERVAL_MS };
