import { Router } from 'express';
import type { IndexCache } from '../scanner/index-cache.js';
import type { Config } from '../schemas/types.js';

export function createConfigRouter(getCache: () => IndexCache, getConfig: () => Config, setConfig: (c: Config) => void): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json(getConfig());
  });

  router.put('/', async (req, res, next) => {
    try {
      const newConfig = req.body as Config;
      setConfig(newConfig);
      getCache().updateConfig(newConfig);
      await getCache().refresh();
      res.json(newConfig);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
