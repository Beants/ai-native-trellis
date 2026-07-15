import { Router } from 'express';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { globSync } from 'glob';
import type { IndexCache } from '../scanner/index-cache.js';
import { ApiError } from '../lib/error.js';
import { TaskSchema } from '../schemas/types.js';
import type { TaskStatus } from '../schemas/types.js';

export function createTasksRouter(getCache: () => IndexCache): Router {
  const router = Router();

  router.get('/:projectId/:taskId', (req, res, next) => {
    try {
      const { projectId, taskId } = req.params;
      const project = getCache().get(projectId);
      if (!project) {
        throw new ApiError('NOT_FOUND', `Project '${projectId}' not found`);
      }
      const task = project.tasks.find((t) => t.id === taskId || t.name === taskId);
      if (!task) {
        throw new ApiError('NOT_FOUND', `Task '${taskId}' not found in project '${projectId}'`);
      }

      const taskDir = findTaskDirByTaskId(project.path, taskId);
      const prd = safeRead(join(taskDir, 'prd.md'));
      const design = safeRead(join(taskDir, 'design.md'));
      const implement = safeRead(join(taskDir, 'implement.md'));

      res.json({ task, taskDir, prd, design, implement });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:projectId/:taskId', async (req, res, next) => {
    try {
      const { projectId, taskId } = req.params;
      const project = getCache().get(projectId);
      if (!project) {
        throw new ApiError('NOT_FOUND', `Project '${projectId}' not found`);
      }

      const taskDir = findTaskDirByTaskId(project.path, taskId);
      const taskJsonPath = join(taskDir, 'task.json');
      if (!existsSync(taskJsonPath)) {
        throw new ApiError('NOT_FOUND', `task.json for '${taskId}' not found`);
      }

      const existing = JSON.parse(readFileSync(taskJsonPath, 'utf-8'));
      const updates = req.body as { status?: TaskStatus; priority?: string };

      if (updates.status) {
        existing.status = updates.status;
        if (updates.status === 'completed' && !existing.completedAt) {
          existing.completedAt = new Date().toISOString().slice(0, 10);
        }
        if (updates.status !== 'completed') {
          existing.completedAt = null;
        }
      }
      if (updates.priority) {
        existing.priority = updates.priority;
      }

      const validated = TaskSchema.parse(existing);
      writeFileSync(taskJsonPath, JSON.stringify(validated, null, 2) + '\n', 'utf-8');

      await getCache().refresh();

      res.json({ ok: true, task: validated });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:projectId', async (req, res, next) => {
    try {
      const { projectId } = req.params;
      const project = getCache().get(projectId);
      if (!project) {
        throw new ApiError('NOT_FOUND', `Project '${projectId}' not found`);
      }

      const body = req.body as { title: string; status?: TaskStatus; priority?: string };
      if (!body.title || typeof body.title !== 'string') {
        throw new ApiError('INVALID_CONFIG', 'title is required');
      }

      const slug = body.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'task';
      const datePrefix = new Date().toISOString().slice(5, 10).replace('-', '-');
      const taskDirName = `${datePrefix}-${slug}`;
      const tasksRoot = join(project.path, '.trellis', 'tasks');
      const taskDir = join(tasksRoot, taskDirName);

      if (!existsSync(taskDir)) {
        mkdirSync(taskDir, { recursive: true });
      }

      const taskId = slug;
      const newTask = {
        id: taskId,
        name: taskId,
        title: body.title,
        description: '',
        status: body.status ?? 'planning',
        priority: body.priority ?? 'P2',
        creator: 'dashboard',
        assignee: 'dashboard',
        createdAt: new Date().toISOString().slice(0, 10),
        completedAt: null,
        branch: null,
        base_branch: null,
        worktree_path: null,
        pr_url: null,
        subtasks: [],
        children: [],
        parent: null,
        relatedFiles: [],
        notes: '',
        meta: {},
      };

      const validated = TaskSchema.parse(newTask);
      writeFileSync(join(taskDir, 'task.json'), JSON.stringify(validated, null, 2) + '\n', 'utf-8');
      writeFileSync(join(taskDir, 'prd.md'), `# ${body.title}\n\n`, 'utf-8');

      await getCache().refresh();

      res.status(201).json({ ok: true, task: validated, taskDir });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

function findTaskDirByTaskId(projectPath: string, taskId: string): string {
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
  return join(tasksRoot, taskId);
}

function safeRead(path: string): string | null {
  try {
    return readFileSync(path, 'utf-8');
  } catch {
    return null;
  }
}
