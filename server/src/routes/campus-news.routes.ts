import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireRole, AuthenticatedRequest } from '../middleware/auth.js';
import { emitCampusNewsNotification } from '../services/report-notifier.service.js';

const router = Router();

// GET /api/settings/campus-news
router.get('/', async (req: Request, res: Response): Promise<any> => {
  try {
    const rawLimit = Number.parseInt(String(req.query.limit ?? ''), 10);
    const take = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 200) : 100;
    const news = await prisma.campusNews.findMany({
      orderBy: { createdAt: 'desc' },
      take,
    });
    res.json(news);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch campus news' });
  }
});

// POST /api/settings/campus-news
router.post('/', requireRole('ADMIN', 'MRF'), async (req: Request, res: Response): Promise<any> => {
  try {
    const { title, body, tag, tagColor, iconColor } = req.body;
    const news = await prisma.campusNews.create({
      data: {
        title: title || '',
        body: body || '',
        tag: tag || 'UPDATE',
        tagColor: tagColor || 'bg-emerald-100 text-emerald-700 border-emerald-200',
        iconColor: iconColor || 'bg-emerald-500',
      },
    });

    // Published news is announced to learners and faculty on their own devices.
    if (news.isPublished) {
      void emitCampusNewsNotification(news, (req as AuthenticatedRequest).userName);
    }

    res.json(news);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to create campus news' });
  }
});

// PATCH /api/settings/campus-news/:id
router.patch('/:id', requireRole('ADMIN', 'MRF'), async (req: Request, res: Response): Promise<any> => {
  try {
    const id = String(req.params.id);
    const { title, body, tag, tagColor, iconColor, isPublished } = req.body;

    const existing = await prisma.campusNews.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Campus news not found', code: 'NOT_FOUND' });
    }

    const news = await prisma.campusNews.update({
      where: { id },
      data: {
        ...(title !== undefined && { title }),
        ...(body !== undefined && { body }),
        ...(tag !== undefined && { tag }),
        ...(tagColor !== undefined && { tagColor }),
        ...(iconColor !== undefined && { iconColor }),
        ...(isPublished !== undefined && { isPublished }),
      },
    });

    // Only a publish transition is announced; routine edits stay quiet.
    if (news.isPublished && !existing.isPublished) {
      void emitCampusNewsNotification(news, (req as AuthenticatedRequest).userName);
    }

    res.json(news);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update campus news' });
  }
});

// DELETE /api/settings/campus-news/:id
router.delete('/:id', requireRole('ADMIN', 'MRF'), async (req: Request, res: Response): Promise<any> => {
  try {
    const id = String(req.params.id);
    await prisma.campusNews.delete({ where: { id } });
    res.json({ message: 'Deleted' });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to delete campus news' });
  }
});

export default router;
