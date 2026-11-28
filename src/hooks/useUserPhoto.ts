import { useEffect, useSyncExternalStore } from 'react';
import {
  PHOTO_REFRESH_INTERVAL_MS,
  getCachedUserPhoto,
  requestMyPhoto,
  requestUserPhoto,
  subscribeUserPhotos,
} from '../services/userPhotos';

/**
 * Resolve an EnrollPro portrait URL for a user id. `self` uses the single
 * `/api/media/me/photo` endpoint; roster/leaderboard avatars share one batch.
 */
export function useUserPhoto(
  userId?: string | null,
  options?: { self?: boolean },
): string | null {
  const self = options?.self === true;

  const photoUrl = useSyncExternalStore(
    subscribeUserPhotos,
    () => getCachedUserPhoto(userId),
    () => null,
  );

  useEffect(() => {
    if (!userId) return;

    const load = () => {
      if (self) requestMyPhoto(userId);
      else requestUserPhoto(userId);
    };

    load();
    const interval = window.setInterval(load, PHOTO_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [userId, self]);

  return photoUrl;
}
