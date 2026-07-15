import { Router } from 'express';
import type { IndexCache } from '../scanner/index-cache.js';
import type { WorkflowVersionCache } from '../scanner/workflow-version-cache.js';
import type { Config } from '../schemas/types.js';
import { computeWorkflowVersion } from '../scanner/workflow-version.js';

/**
 * GET /api/projects/:projectId/workflow-version?force=1
 *
 * Returns combined A1 (core runtime) + A2 (custom workflow) drift status.
 * `force=1` bypasses the TTL cache. 404 when the project is unknown.
 */
export function createWorkflowVersionRouter(
  getCache: () => IndexCache,
  getConfig: () => Config,
  getVersionCache: () => WorkflowVersionCache,
): Router {
  const router = Router();

  router.get('/projects/:projectId/workflow-version', async (req, res, next) => {
    try {
      const projectId = req.params.projectId!;
      const force = req.query.force === '1';

      const project = getCache().get(projectId);
      if (!project) {
        res
          .status(404)
          .json({ error: { code: 'NOT_FOUND', message: `project "${projectId}" not found` } });
        return;
      }

      const status = await getVersionCache().compute(projectId, force, () =>
        computeWorkflowVersion(project.path, getConfig().marketplace, projectId),
      );
      res.json({ status });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
