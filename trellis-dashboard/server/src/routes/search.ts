import { Router } from 'express';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { globSync } from 'glob';
import type { IndexCache } from '../scanner/index-cache.js';
import type { SearchResult } from '../schemas/types.js';
import { searchSpec, searchJournal } from '../scanner/knowledge-search.js';

const MAX_RESULTS = 50;

/**
 * GET /api/search?q=<kw>&source=all|task|spec|journal
 *
 * Cross-project keyword search over task (title/description/prd), spec bodies,
 * and journals. `source` defaults to `all` (back-compat: callers that omit it
 * still get task results). Capped at MAX_RESULTS.
 */
export function createSearchRouter(getCache: () => IndexCache): Router {
  const router = Router();

  router.get('/', (req, res, next) => {
    try {
      const q = ((req.query.q as string | undefined) ?? '').toLowerCase().trim();
      const source = ((req.query.source as string | undefined) ?? 'all') as
        | 'all' | 'task' | 'spec' | 'journal';
      if (!q || q.length < 2) {
        res.json({ results: [] as SearchResult[] });
        return;
      }

      const projects = getCache().list();
      const results: SearchResult[] = [];

      for (const project of projects) {
        if (results.length >= MAX_RESULTS) break;

        if (source === 'all' || source === 'task') {
          for (const task of project.tasks) {
            if (results.length >= MAX_RESULTS) break;
            const hit = matchTask(project.path, project.id, task, q);
            if (hit) results.push(hit);
          }
        }
        if (source === 'all' || source === 'spec') {
          for (const r of searchSpec(project.path, project.id, q)) {
            if (results.length >= MAX_RESULTS) break;
            results.push(r);
          }
        }
        if (source === 'all' || source === 'journal') {
          for (const r of searchJournal(project.path, project.id, q)) {
            if (results.length >= MAX_RESULTS) break;
            results.push(r);
          }
        }
      }

      res.json({ results: results.slice(0, MAX_RESULTS) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

function matchTask(
  projectPath: string,
  projectId: string,
  task: { id: string; title: string; description: string; status: string },
  q: string,
): SearchResult | null {
  if (task.title.toLowerCase().includes(q)) {
    return { projectId, taskId: task.id, title: task.title, status: task.status, source: 'task', matchedIn: 'title', snippet: task.title };
  }
  if (task.description.toLowerCase().includes(q)) {
    return { projectId, taskId: task.id, title: task.title, status: task.status, source: 'task', matchedIn: 'description', snippet: task.description.slice(0, 100) };
  }
  const taskDir = findTaskDir(projectPath, task.id);
  const prdPath = join(taskDir, 'prd.md');
  if (existsSync(prdPath)) {
    try {
      const prd = readFileSync(prdPath, 'utf-8');
      const idx = prd.toLowerCase().indexOf(q);
      if (idx >= 0) {
        const start = Math.max(0, idx - 40);
        const end = Math.min(prd.length, idx + q.length + 40);
        const snippet = (start > 0 ? '...' : '') + prd.slice(start, end).trim() + (end < prd.length ? '...' : '');
        return { projectId, taskId: task.id, title: task.title, status: task.status, source: 'task', matchedIn: 'prd', snippet };
      }
    } catch {
      // ignore unreadable prd
    }
  }
  return null;
}

function findTaskDir(projectPath: string, taskId: string): string {
  const tasksRoot = join(projectPath, '.trellis', 'tasks');
  const matches = globSync(join(tasksRoot, '**', 'task.json'));
  for (const jsonPath of matches) {
    try {
      const json = JSON.parse(readFileSync(jsonPath, 'utf-8'));
      if (json.id === taskId || json.name === taskId) {
        return jsonPath.slice(0, Math.max(0, jsonPath.lastIndexOf('/')));
      }
    } catch {
      // ignore malformed task.json
    }
  }
  return join(tasksRoot, taskId);
}
