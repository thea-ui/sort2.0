import { Router, Request, Response } from 'express';
import { requireAdmin } from '../middleware/auth.js';
import { loadOffensePolicy, saveOffensePolicy } from '../services/offense-policy.service.js';

const router = Router();

router.get('/', requireAdmin, async (_req: Request, res: Response): Promise<any> => {
  try {
    return res.json(await loadOffensePolicy());
  } catch (error: any) {
    console.error('[OffensePolicy] Load failed:', error?.message || error);
    return res.status(500).json({ error: 'Failed to load offense policy' });
  }
});

router.put('/', requireAdmin, async (req: Request, res: Response): Promise<any> => {
  try {
    const policy = await saveOffensePolicy(req.body);
    return res.json(policy);
  } catch (error: any) {
    if (error?.code === 'INVALID_OFFENSE_POLICY') {
      return res.status(400).json({ error: error.message, code: error.code });
    }
    console.error('[OffensePolicy] Save failed:', error?.message || error);
    return res.status(500).json({ error: 'Failed to save offense policy' });
  }
});

export default router;
