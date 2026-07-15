import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/index.js';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { computeHash } from '../src/scanner/workflow-version.js';

let project: string;
let state: ReturnType<typeof createApp>;

beforeAll(async () => {
  // Pin npm latest so versionStatus is deterministic (no network).
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify({ version: '0.6.6' }), { status: 200 }),
  );

  project = mkdtempSync(join(tmpdir(), 'wfroute-'));
  mkdirSync(join(project, '.trellis'), { recursive: true });
  writeFileSync(join(project, '.trellis', '.version'), '0.6.6');
  writeFileSync(join(project, '.trellis', 'workflow.md'), 'native');
  writeFileSync(
    join(project, '.trellis', '.template-hashes.json'),
    JSON.stringify({
      __version: 2,
      hashes: { '.trellis/workflow.md': computeHash('native') },
    }),
  );

  const cfg = {
    version: 1 as const,
    projects: [{ id: 'p1', name: 'P1', path: project, hidden: false }],
    multica: { workspacesRoot: '/tmp/non-existent-multica' },
    refresh: { autoRefresh: false, intervalSeconds: 60 },
    hiddenWorktrees: [],
  };
  state = createApp(cfg);
  state.cache.updateConfig(state.getConfig());
  await state.cache.refresh();
});

afterAll(() => {
  rmSync(project, { recursive: true, force: true });
  vi.restoreAllMocks();
});

describe('GET /api/projects/:projectId/workflow-version', () => {
  it('returns combined status for a known project', async () => {
    const res = await request(state.app).get('/api/projects/p1/workflow-version');
    expect(res.status).toBe(200);
    expect(res.body.status.projectId).toBe('p1');
    expect(res.body.status.overall).toBe('up-to-date');
    expect(res.body.status.workflow.id).toBe('native');
    expect(res.body.status.core.localVersion).toBe('0.6.6');
  });

  it('responds 404 for an unknown project', async () => {
    const res = await request(state.app).get('/api/projects/nope/workflow-version');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('honors force=1', async () => {
    const res = await request(state.app).get('/api/projects/p1/workflow-version?force=1');
    expect(res.status).toBe(200);
    expect(res.body.status.projectId).toBe('p1');
  });
});
