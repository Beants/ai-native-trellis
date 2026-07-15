import { describe, it, expect } from 'vitest';
import type { ProjectData, RichTask } from '../src/schemas/types.js';
import { synthesizeProjectAttention, synthesizeCrossProjectAttention } from '../src/scanner/attention.js';

function makeTask(overrides: Partial<RichTask> = {}): RichTask {
  return {
    id: 'test-task',
    name: 'test-task',
    title: 'Test Task',
    description: '',
    status: 'in_progress',
    priority: 'P0',
    creator: 'test',
    assignee: 'test',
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
    projectId: 'p1',
    hasPrd: true,
    hasDesign: false,
    hasImplement: false,
    lastActivityAt: new Date(),
    isArchived: false,
    ...overrides,
  };
}

function makeProject(tasks: RichTask[]): ProjectData {
  return {
    id: 'p1',
    name: 'Project 1',
    path: '/tmp/p1',
    configSummary: { packages: [], defaultPackage: null },
    specIndexes: [],
    tasks,
    worktrees: [{ type: 'main' as const, path: '/tmp/p1', branch: null, projectName: 'Project 1' }],
    developers: [],
    lastActivityAt: new Date(),
  };
}

describe('attention scanner', () => {
  it('returns empty for project with no issues', () => {
    const project = makeProject([makeTask()]);
    const items = synthesizeProjectAttention(project);
    expect(items).toHaveLength(0);
  });

  it('detects stale planning task (>7 days)', () => {
    const oldDate = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10);
    const project = makeProject([makeTask({ status: 'planning', createdAt: oldDate })]);
    const items = synthesizeProjectAttention(project);
    expect(items.some((i) => i.kind === 'stale-task')).toBe(true);
  });

  it('detects stale in_progress task (>14 days)', () => {
    const oldDate = new Date(Date.now() - 20 * 86400000).toISOString().slice(0, 10);
    const project = makeProject([makeTask({ status: 'in_progress', createdAt: oldDate })]);
    const items = synthesizeProjectAttention(project);
    expect(items.some((i) => i.kind === 'stale-task')).toBe(true);
  });

  it('detects missing-plan for in_progress without prd', () => {
    const project = makeProject([makeTask({ hasPrd: false })]);
    const items = synthesizeProjectAttention(project);
    expect(items.some((i) => i.kind === 'missing-plan')).toBe(true);
  });

  it('detects gate-failure from evidenceSummary hardFailures', () => {
    const task = makeTask() as RichTask & {
      evidenceRuntime?: { evidenceSummary?: { hardFailures: number; softScars: number; total: number; pass: number; fail: number; warn: number; skipped: number; latestAt: string | null; recentEvents: unknown[] } };
    };
    task.evidenceRuntime = {
      evidenceSummary: { hardFailures: 2, softScars: 0, total: 5, pass: 3, fail: 2, warn: 0, skipped: 0, latestAt: '2026-07-08T10:00:00Z', recentEvents: [] },
    };
    const project = makeProject([task]);
    const items = synthesizeProjectAttention(project);
    expect(items.some((i) => i.kind === 'gate-failure' && i.severity === 'critical')).toBe(true);
  });

  it('detects soft-scar from evidenceSummary softScars', () => {
    const task = makeTask() as RichTask & {
      evidenceRuntime?: { evidenceSummary?: { hardFailures: number; softScars: number; total: number; pass: number; fail: number; warn: number; skipped: number; latestAt: string | null; recentEvents: unknown[] } };
    };
    task.evidenceRuntime = {
      evidenceSummary: { hardFailures: 0, softScars: 3, total: 5, pass: 2, fail: 0, warn: 3, skipped: 0, latestAt: '2026-07-08T10:00:00Z', recentEvents: [] },
    };
    const project = makeProject([task]);
    const items = synthesizeProjectAttention(project);
    expect(items.some((i) => i.kind === 'soft-scar' && i.severity === 'warning')).toBe(true);
  });

  it('detects baseline-regression from blocking diff', () => {
    const task = makeTask() as RichTask & {
      evidenceRuntime?: { baselineDiff?: { blocking: boolean; newFailures: string[]; knownFailures: string[]; resolvedFailures: string[]; beforeAt: string | null; afterAt: string | null } };
    };
    task.evidenceRuntime = {
      baselineDiff: { blocking: true, newFailures: ['err1'], knownFailures: [], resolvedFailures: [], beforeAt: null, afterAt: null },
    };
    const project = makeProject([task]);
    const items = synthesizeProjectAttention(project);
    expect(items.some((i) => i.kind === 'baseline-regression' && i.severity === 'critical')).toBe(true);
  });

  it('ranks critical above warning', () => {
    const criticalTask = makeTask({ id: 'critical', status: 'in_progress', createdAt: new Date(Date.now() - 20 * 86400000).toISOString().slice(0, 10) }) as RichTask & {
      evidenceRuntime?: { evidenceSummary?: { hardFailures: number; softScars: number; total: number; pass: number; fail: number; warn: number; skipped: number; latestAt: string | null; recentEvents: unknown[] } };
    };
    criticalTask.evidenceRuntime = {
      evidenceSummary: { hardFailures: 1, softScars: 0, total: 1, pass: 0, fail: 1, warn: 0, skipped: 0, latestAt: null, recentEvents: [] },
    };
    const project = makeProject([criticalTask]);
    const items = synthesizeProjectAttention(project);
    const criticalIdx = items.findIndex((i) => i.severity === 'critical');
    const warningIdx = items.findIndex((i) => i.severity === 'warning');
    expect(criticalIdx).toBeLessThan(warningIdx);
  });

  it('synthesizes cross-project top N', () => {
    const projects = [makeProject([makeTask({ id: 't1', hasPrd: false })]), makeProject([makeTask({ id: 't2', hasPrd: false })])];
    const items = synthesizeCrossProjectAttention(projects, 1);
    expect(items).toHaveLength(1);
  });

  it('skips archived tasks', () => {
    const project = makeProject([makeTask({ isArchived: true, hasPrd: false })]);
    const items = synthesizeProjectAttention(project);
    expect(items).toHaveLength(0);
  });
});
