import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/index.js';
import { join } from 'node:path';

const FIXTURE = join(import.meta.dirname, 'fixtures', 'seed-project');

const fixtureConfig = {
  version: 1 as const,
  projects: [
    { id: 'seed-project', name: 'seed-project', path: FIXTURE, hidden: false },
  ],
  multica: { workspacesRoot: '/tmp/non-existent-multica' },
  refresh: { autoRefresh: true, intervalSeconds: 30 },
  hiddenWorktrees: [],
};

let state: ReturnType<typeof createApp>;

beforeAll(async () => {
  state = createApp(fixtureConfig);
  state.cache.updateConfig(fixtureConfig);
  await state.cache.refresh();
});

describe('GET /api/health', () => {
  it('returns ok with scannedAt', async () => {
    const res = await request(state.app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.scannedAt).toBeDefined();
  });
});

describe('GET /api/projects', () => {
  it('returns overview', async () => {
    const res = await request(state.app).get('/api/projects');
    expect(res.status).toBe(200);
    expect(res.body.projects.length).toBe(1);
    expect(res.body.projects[0]).toMatchObject({
      id: 'seed-project',
      taskCounts: { planning: 1, in_progress: 1, completed: 3 },
    });
  });
});

describe('GET /api/projects/:id', () => {
  it('returns project detail', async () => {
    const res = await request(state.app).get('/api/projects/seed-project');
    expect(res.status).toBe(200);
    expect(res.body.id).toBe('seed-project');
    expect(res.body.tasks.length).toBe(5);
  });

  it('returns 404 for unknown project', async () => {
    const res = await request(state.app).get('/api/projects/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('GET /api/tasks/:projectId/:taskId', () => {
  it('returns task + prd markdown', async () => {
    const res = await request(state.app).get('/api/tasks/seed-project/task-in-progress');
    expect(res.status).toBe(200);
    expect(res.body.task.id).toBe('task-in-progress');
    expect(res.body.prd).toContain('# In Progress PRD');
    expect(res.body.prd).toContain('mermaid');
    expect(res.body.design).toContain('Design doc');
  });

  it('returns 404 for unknown task', async () => {
    const res = await request(state.app).get('/api/tasks/seed-project/nope');
    expect(res.status).toBe(404);
  });
});

describe('GET /api/config', () => {
  it('returns current config', async () => {
    const res = await request(state.app).get('/api/config');
    expect(res.status).toBe(200);
    expect(res.body.projects[0].id).toBe('seed-project');
  });
});

describe('POST /api/refresh', () => {
  it('triggers a refresh', async () => {
    const res = await request(state.app).post('/api/refresh');
    expect(res.status).toBe(200);
    expect(res.body.scanned).toBe(1);
  });
});

describe('POST /api/scan-worktrees', () => {
  it('triggers worktree discovery', async () => {
    const res = await request(state.app).post('/api/scan-worktrees');
    expect(res.status).toBe(200);
    expect(res.body.scanned).toBe(1);
  });
});
