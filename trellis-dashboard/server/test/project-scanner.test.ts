import { describe, it, expect } from 'vitest';
import { scanProject } from '../src/scanner/project-scanner.js';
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

describe('scanProject', () => {
  it('returns a ProjectData with expected shape', async () => {
    const data = await scanProject(ref, config);
    expect(data.id).toBe('seed-project');
    expect(data.scanError).toBeUndefined();
    expect(data.tasks.length).toBe(5);
    expect(data.tasks.some((t) => t.isArchived)).toBe(true);
  });

  it('parses config.yaml packages', async () => {
    const data = await scanProject(ref, config);
    expect(data.configSummary.packages.sort()).toEqual(['backend', 'frontend']);
    expect(data.configSummary.defaultPackage).toBe('frontend');
  });

  it('reads spec indexes', async () => {
    const data = await scanProject(ref, config);
    const pkgs = data.specIndexes.map((s) => s.package).sort();
    expect(pkgs).toEqual(['frontend', 'guides']);
  });

  it('reads developers (CJK name)', async () => {
    const data = await scanProject(ref, config);
    expect(data.developers).toContain('马旭（Lucius）');
  });

  it('returns scanError for missing .trellis', async () => {
    const bad: ProjectRef = { ...ref, path: '/tmp/does-not-exist-xyz' };
    const data = await scanProject(bad, config);
    expect(data.scanError).toContain('.trellis/ not found');
  });

  it('skips broken task.json without throwing', async () => {
    const data = await scanProject(ref, config);
    expect(data.tasks.find((t) => t.id === 'broken-task')).toBeUndefined();
  });

  it('discovers tasks in monthly-bucket archive subdirectories (YYYY-MM/<task-id>)', async () => {
    const data = await scanProject(ref, config);
    const bucketed = data.tasks.find((t) => t.id === 'monthly-bucket-task');
    expect(bucketed).toBeDefined();
    expect(bucketed?.isArchived).toBe(true);
  });

  it('preserves relatedFiles/notes/meta from task.json', async () => {
    const data = await scanProject(ref, config);
    const inProgress = data.tasks.find((t) => t.id === 'task-in-progress');
    expect(inProgress?.relatedFiles).toEqual(['src/foo.ts']);
    expect(inProgress?.notes).toBe('in progress note');
    expect(inProgress?.meta).toEqual({ custom: 'value' });
  });

  it('discovers main repo worktree', async () => {
    const data = await scanProject(ref, config);
    expect(data.worktrees.length).toBeGreaterThanOrEqual(1);
    expect(data.worktrees[0]?.type).toBe('main');
  });

  it('lastActivityAt is computed', async () => {
    const data = await scanProject(ref, config);
    expect(data.lastActivityAt.getTime()).toBeGreaterThan(0);
  });
});
