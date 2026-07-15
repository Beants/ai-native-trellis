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
  refresh: { autoRefresh: false, intervalSeconds: 60 },
  hiddenWorktrees: [],
};

let state: ReturnType<typeof createApp>;

beforeAll(async () => {
  state = createApp(fixtureConfig);
  state.cache.updateConfig(fixtureConfig);
  await state.cache.refresh();
});

describe('GET /api/projects/:projectId/spec/:package/:fileName', () => {
  it('returns spec markdown content for valid path', async () => {
    const res = await request(state.app).get('/api/projects/seed-project/spec/guides/index.md');
    expect(res.status).toBe(200);
    expect(res.body.package).toBe('guides');
    expect(res.body.fileName).toBe('index.md');
    expect(res.body.content).toContain('Thinking Guides');
    expect(res.body.filePath).toContain('guides/index.md');
  });

  it('returns 400 for path traversal in fileName', async () => {
    const res = await request(state.app).get('/api/projects/seed-project/spec/guides/..%2F..%2Fetc%2Fpasswd');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_SPEC_PATH');
  });

  it('returns 400 for path traversal in package', async () => {
    const res = await request(state.app).get('/api/projects/seed-project/spec/..%2Fetc/passwd.md');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_SPEC_PATH');
  });

  it('returns 400 for illegal characters in fileName', async () => {
    const res = await request(state.app).get('/api/projects/seed-project/spec/guides/foo<bar>.md');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_SPEC_PATH');
  });

  it('returns 404 for non-existent package', async () => {
    const res = await request(state.app).get('/api/projects/seed-project/spec/nonexistent/file.md');
    expect(res.status).toBe(404);
  });

  it('returns 404 for non-existent file in existing package', async () => {
    const res = await request(state.app).get('/api/projects/seed-project/spec/guides/nonexistent.md');
    expect(res.status).toBe(404);
  });

  it('returns 404 for non-existent project', async () => {
    const res = await request(state.app).get('/api/projects/nope/spec/guides/index.md');
    expect(res.status).toBe(404);
  });
});
