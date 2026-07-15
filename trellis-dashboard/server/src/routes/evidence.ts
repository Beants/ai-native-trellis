import { Router } from 'express';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { globSync } from 'glob';
import type { IndexCache } from '../scanner/index-cache.js';
import { ApiError } from '../lib/error.js';
import { parseEvidenceRuntime } from '../scanner/evidence-runtime.js';
import { parsePlanReadiness } from '../scanner/plan-readiness.js';
import { synthesizeProjectAttention, synthesizeCrossProjectAttention } from '../scanner/attention.js';

export function createEvidenceRouter(getCache: () => IndexCache): Router {
  const router = Router();

  router.get('/overview/attention', (_req, res, next) => {
    try {
      const projects = getCache().list();
      const items = synthesizeCrossProjectAttention(projects, 5);
      res.json({ items, count: items.length });
    } catch (err) {
      next(err);
    }
  });

  router.get('/projects/:projectId/attention', (req, res, next) => {
    try {
      const project = getCache().get(req.params.projectId!);
      if (!project) {
        throw new ApiError('NOT_FOUND', `Project '${req.params.projectId}' not found`);
      }
      const items = synthesizeProjectAttention(project);
      res.json({ items, count: items.length });
    } catch (err) {
      next(err);
    }
  });

  router.get('/projects/:projectId/tasks/:taskId/evidence', (req, res, next) => {
    try {
      const { projectId, taskId } = req.params;
      const project = getCache().get(projectId!);
      if (!project) {
        throw new ApiError('NOT_FOUND', `Project '${projectId}' not found`);
      }
      const taskDir = findTask(project.path, taskId!);
      if (!taskDir) {
        throw new ApiError('NOT_FOUND', `Task '${taskId}' not found in project '${projectId}'`);
      }
      const evidence = parseEvidenceRuntime(taskDir);
      res.json({ taskId, ...evidence });
    } catch (err) {
      next(err);
    }
  });

  router.get('/projects/:projectId/tasks/:taskId/baseline', (req, res, next) => {
    try {
      const { projectId, taskId } = req.params;
      const project = getCache().get(projectId!);
      if (!project) {
        throw new ApiError('NOT_FOUND', `Project '${projectId}' not found`);
      }
      const taskDir = findTask(project.path, taskId!);
      if (!taskDir) {
        throw new ApiError('NOT_FOUND', `Task '${taskId}' not found in project '${projectId}'`);
      }
      const evidence = parseEvidenceRuntime(taskDir);
      res.json({ taskId, baselineDiff: evidence.baselineDiff });
    } catch (err) {
      next(err);
    }
  });

  router.get('/projects/:projectId/tasks/:taskId/plan-readiness', (req, res, next) => {
    try {
      const { projectId, taskId } = req.params;
      const project = getCache().get(projectId!);
      if (!project) {
        throw new ApiError('NOT_FOUND', `Project '${projectId}' not found`);
      }
      const taskDir = findTask(project.path, taskId!);
      if (!taskDir) {
        throw new ApiError('NOT_FOUND', `Task '${taskId}' not found in project '${projectId}'`);
      }
      const readiness = parsePlanReadiness(taskDir);
      res.json({ taskId, readiness });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

function findTask(projectPath: string, taskId: string): string | null {
  const tasksRoot = join(projectPath, '.trellis', 'tasks');
  const matches = globSync(join(tasksRoot, '**', 'task.json'));
  for (const jsonPath of matches) {
    try {
      const json = JSON.parse(readFileSync(jsonPath, 'utf-8'));
      if (json.id === taskId || json.name === taskId) {
        return jsonPath.slice(0, Math.max(0, jsonPath.lastIndexOf('/')));
      }
    } catch {
      continue;
    }
  }
  return null;
}
