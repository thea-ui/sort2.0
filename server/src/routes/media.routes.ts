import { Router, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { authenticate, AuthenticatedRequest } from '../middleware/auth.js';
import {
  EnrollProMediaError,
  MAX_MEDIA_BATCH_SIZE,
  getBatchSignedPhotos,
  getSignedPhoto,
  resolveUserPhotoIdentity,
} from '../services/enrollpro-media.service.js';

const router = Router();

const MEDIA_USER_SELECT = {
  id: true,
  role: true,
  employeeId: true,
  enrollproLrn: true,
  syncSource: true,
} as const;

function noStore(res: Response): void {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0, must-revalidate');
}

function sendMediaError(res: Response, error: unknown, action: string): Response {
  if (error instanceof EnrollProMediaError) {
    if (error.status === 400) {
      return res.status(400).json({ code: error.code || 'BAD_REQUEST', message: error.message });
    }
    // The local session is valid; an upstream 401/403 means SORT's integration
    // key is wrong or expired. Never echo EnrollPro's auth verdict.
    if (error.misconfigured || error.unreachable || error.status === 401 || error.status === 403) {
      console.warn(`[Media] EnrollPro unavailable during ${action}: ${error.code || error.message}`);
      return res.status(503).json({
        code: 'ENROLLPRO_MEDIA_UNAVAILABLE',
        message: 'EnrollPro media service is currently unavailable.',
      });
    }
    console.warn(`[Media] EnrollPro error during ${action}: HTTP ${error.status ?? 'unknown'} ${error.code || ''}`.trim());
    return res.status(502).json({
      code: 'ENROLLPRO_MEDIA_ERROR',
      message: 'EnrollPro media service returned an unexpected response.',
    });
  }

  console.error(`[Media] ${action} failed:`, error);
  return res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Failed to resolve media photo.' });
}

// GET /api/media/me/photo
// Resolves the signed-in user's own EnrollPro portrait via LRN/Employee ID.
router.get('/me/photo', authenticate, async (req, res): Promise<any> => {
  noStore(res);

  try {
    const { userId } = req as AuthenticatedRequest;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: MEDIA_USER_SELECT,
    });

    if (!user) {
      return res.status(404).json({ code: 'NOT_FOUND', message: 'User not found.' });
    }

    const identity = resolveUserPhotoIdentity(user);
    if (!identity) {
      return res.status(404).json({
        code: 'NOT_FOUND',
        message: 'No EnrollPro media photo is available for this account.',
      });
    }

    const photo = await getSignedPhoto(identity.entityType, identity.id);
    if (!photo) {
      return res.status(404).json({
        code: 'NOT_FOUND',
        message: 'No media photo found for the specified entity.',
      });
    }

    return res.json({
      signedUrl: photo.signedUrl,
      expiresAt: photo.expiresAt,
      expiresInSeconds: photo.expiresInSeconds,
    });
  } catch (error) {
    return sendMediaError(res, error, 'self portrait');
  }
});

// POST /api/media/users/photos
// Batch portrait resolution for rosters, leaderboards and user directories.
router.post('/users/photos', authenticate, async (req, res): Promise<any> => {
  noStore(res);

  try {
    const raw = (req.body as { userIds?: unknown } | undefined)?.userIds;
    if (!Array.isArray(raw) || raw.length === 0) {
      return res.status(400).json({
        code: 'BAD_REQUEST',
        message: 'userIds must be a non-empty array.',
      });
    }

    const userIds = Array.from(
      new Set(
        raw
          .filter((value): value is string => typeof value === 'string')
          .map((value) => value.trim())
          .filter(Boolean),
      ),
    );

    if (userIds.length === 0) {
      return res.status(400).json({
        code: 'BAD_REQUEST',
        message: 'userIds must contain at least one user id.',
      });
    }
    if (userIds.length > MAX_MEDIA_BATCH_SIZE) {
      return res.status(400).json({
        code: 'BAD_REQUEST',
        message: `A batch may contain at most ${MAX_MEDIA_BATCH_SIZE} users.`,
      });
    }

    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: MEDIA_USER_SELECT,
    });
    const usersById = new Map(users.map((user) => [user.id, user]));

    const mediaRequests: Array<{ entityType: 'learner' | 'teacher'; id: string }> = [];
    const identityByUserId = new Map<string, { entityType: 'learner' | 'teacher'; id: string }>();

    for (const userId of userIds) {
      const user = usersById.get(userId);
      const identity = user ? resolveUserPhotoIdentity(user) : null;
      if (!identity) continue;
      identityByUserId.set(userId, identity);
      mediaRequests.push(identity);
    }

    const photos = mediaRequests.length > 0 ? await getBatchSignedPhotos(mediaRequests) : [];
    const photosByIdentity = new Map(
      photos.map((photo) => [`${photo.entityType}:${photo.id.toLowerCase()}`, photo]),
    );

    return res.json({
      items: userIds.map((userId) => {
        const identity = identityByUserId.get(userId);
        const photo = identity
          ? photosByIdentity.get(`${identity.entityType}:${identity.id.toLowerCase()}`)
          : null;

        return {
          userId,
          signedUrl: photo?.signedUrl ?? null,
          expiresAt: photo?.expiresAt ?? null,
        };
      }),
    });
  } catch (error) {
    return sendMediaError(res, error, 'user portrait batch');
  }
});

export default router;
