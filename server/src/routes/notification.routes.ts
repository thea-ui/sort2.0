import { Router, Request, Response } from 'express';
import { authenticate, AuthenticatedRequest } from '../middleware/auth.js';
import {
  deleteNotification,
  listForUser,
  markAllRead,
  markRead,
} from '../services/notification.service.js';

const router = Router();

function currentUserId(req: Request): string {
  return (req as AuthenticatedRequest).userId;
}

// GET /api/notifications?limit=50&unreadOnly=true — caller's own feed only.
router.get('/', authenticate, async (req: Request, res: Response): Promise<any> => {
  try {
    const unreadOnly =
      req.query.unreadOnly === 'true' || req.query.unreadOnly === '1';
    const result = await listForUser(currentUserId(req), {
      limit: req.query.limit,
      unreadOnly,
    });
    return res.json(result);
  } catch (error: any) {
    console.error('List notifications error:', error);
    return res.status(500).json({ error: 'Failed to load notifications' });
  }
});

// POST /api/notifications/read-all — mark every own unread row as read.
router.post('/read-all', authenticate, async (req: Request, res: Response): Promise<any> => {
  try {
    const updated = await markAllRead(currentUserId(req));
    return res.json({ updated });
  } catch (error: any) {
    console.error('Mark all notifications read error:', error);
    return res.status(500).json({ error: 'Failed to update notifications' });
  }
});

// POST /api/notifications/:id/read — one own row.
router.post('/:id/read', authenticate, async (req: Request, res: Response): Promise<any> => {
  try {
    const id = String(req.params.id);
    const updated = await markRead(currentUserId(req), id);
    if (!updated) {
      return res.status(404).json({ error: 'Notification not found', code: 'NOT_FOUND' });
    }
    return res.json({ ok: true });
  } catch (error: any) {
    console.error('Mark notification read error:', error);
    return res.status(500).json({ error: 'Failed to update notification' });
  }
});

// DELETE /api/notifications/:id — one own row.
router.delete('/:id', authenticate, async (req: Request, res: Response): Promise<any> => {
  try {
    const id = String(req.params.id);
    const deleted = await deleteNotification(currentUserId(req), id);
    if (!deleted) {
      return res.status(404).json({ error: 'Notification not found', code: 'NOT_FOUND' });
    }
    return res.json({ ok: true });
  } catch (error: any) {
    console.error('Delete notification error:', error);
    return res.status(500).json({ error: 'Failed to delete notification' });
  }
});

export default router;
