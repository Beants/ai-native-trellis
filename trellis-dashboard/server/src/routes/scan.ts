import { Router } from 'express';
import type { IndexCache } from '../scanner/index-cache.js';

export function createScanRouter(getCache: () => IndexCache): Router {
  const router = Router();

  router.post('/scan-worktrees', async (_req, res, next) => {
    try {
      const result = await getCache().refreshWorktrees();
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/refresh', async (_req, res, next) => {
    try {
      const result = await getCache().refresh();
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
