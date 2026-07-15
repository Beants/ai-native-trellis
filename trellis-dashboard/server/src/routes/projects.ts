import { Router } from 'express';
import type { IndexCache } from '../scanner/index-cache.js';
import { ApiError } from '../lib/error.js';

export function createProjectsRouter(getCache: () => IndexCache): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json(getCache().overview());
  });

  router.get('/:projectId', (req, res, next) => {
    try {
      const data = getCache().get(req.params.projectId);
      if (!data) {
        throw new ApiError('NOT_FOUND', `Project '${req.params.projectId}' not found`);
      }
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
