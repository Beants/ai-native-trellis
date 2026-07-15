import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/index.js';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

let project: string;
let state: ReturnType<typeof createApp>;

beforeAll(async () => {
  project = mkdtempSync(join(tmpdir(), 'searchroute-'));
  const specFile = join(project, '.trellis', 'spec', 'guides', 'index.md');
  mkdirSync(dirname(specFile), { recursive: true });
  writeFileSync(specFile, '# Thinking Guides\n\nEvidence activation contract.\n');
  const journalFile = join(project, '.trellis', 'workspace', 'xu', 'journal-1.md');
  mkdirSync(dirname(journalFile), { recursive: true });
  writeFileSync(journalFile, '# Session\n\nEvidence note.\n');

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
});

describe('GET /api/search', () => {
  it('returns spec results for source=spec', async () => {
    const res = await request(state.app).get('/api/search?q=evidence&source=spec');
    expect(res.status).toBe(200);
    expect(res.body.results).toHaveLength(1);
    expect(res.body.results[0].source).toBe('spec');
  });

  it('returns journal results for source=journal', async () => {
    const res = await request(state.app).get('/api/search?q=evidence&source=journal');
    expect(res.status).toBe(200);
    expect(res.body.results[0].source).toBe('journal');
  });

  it('returns no task results when project has no tasks', async () => {
    const res = await request(state.app).get('/api/search?q=evidence&source=task');
    expect(res.status).toBe(200);
    expect(res.body.results).toEqual([]);
  });

  it('returns empty for a query shorter than 2 chars', async () => {
    const res = await request(state.app).get('/api/search?q=e');
    expect(res.body.results).toEqual([]);
  });

  it('defaults to all sources (back-compat)', async () => {
    const res = await request(state.app).get('/api/search?q=evidence');
    const sources = res.body.results.map((r: { source: string }) => r.source).sort();
    expect(sources).toEqual(['journal', 'spec']);
  });
});
