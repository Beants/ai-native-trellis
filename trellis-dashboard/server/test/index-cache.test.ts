import { describe, it, expect, beforeEach } from 'vitest';
import { IndexCache } from '../src/scanner/index-cache.js';
import type { Config, ProjectRef } from '../src/schemas/types.js';
import { join } from 'node:path';

const FIXTURE_PATH = join(import.meta.dirname, 'fixtures', 'seed-project');

const ref: ProjectRef = {
  id: 'seed-project',
  name: 'seed-project',
  path: FIXTURE_PATH,
  hidden: false,
};

const config: Config = {
  version: 1,
  projects: [ref],
  multica: { workspacesRoot: '/tmp/non-existent-multica' },
  refresh: { autoRefresh: true, intervalSeconds: 30 },
  hiddenWorktrees: [],
};

describe('IndexCache', () => {
  let cache: IndexCache;

  beforeEach(() => {
    cache = new IndexCache(config);
  });

  it('refresh scans all visible projects', async () => {
    const result = await cache.refresh();
    expect(result.scanned).toBe(1);
    expect(cache.size).toBe(1);
  });

  it('overview returns counts per status (including archived)', async () => {
    await cache.refresh();
    const ov = cache.overview();
    expect(ov.projects.length).toBe(1);
    const p = ov.projects[0]!;
    expect(p.taskCounts).toEqual({
      planning: 1,
      in_progress: 1,
      completed: 3,
    });
    expect(p.health).toBeDefined();
    expect(p.health.level).toMatch(/^(green|yellow|red)$/);
  });

  it('get returns full ProjectData', async () => {
    await cache.refresh();
    const data = cache.get('seed-project');
    expect(data?.name).toBe('seed-project');
    expect(data?.tasks.length).toBe(5);
  });

  it('get returns undefined for unknown id', async () => {
    await cache.refresh();
    expect(cache.get('nonexistent')).toBeUndefined();
  });

  it('hidden projects are excluded from scan', async () => {
    const hiddenConfig: Config = {
      ...config,
      projects: [{ ...ref, hidden: true }],
    };
    const hiddenCache = new IndexCache(hiddenConfig);
    const result = await hiddenCache.refresh();
    expect(result.scanned).toBe(0);
  });

  it('refreshWorktrees triggers a full re-scan', async () => {
    const r1 = await cache.refresh();
    const r2 = await cache.refreshWorktrees();
    expect(r2.scanned).toBe(r1.scanned);
  });
});
