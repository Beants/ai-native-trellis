import { describe, it, expect } from 'vitest';
import { computeHealth, PLANNING_STUCK_DAYS, IN_PROGRESS_STUCK_DAYS } from '../src/scanner/health.js';
import type { RichTask } from '../src/schemas/types.js';

const NOW = new Date('2026-07-06T00:00:00Z');
const DAY = 86_400_000;

function task(overrides: Partial<RichTask>): RichTask {
  return {
    id: 't', name: 't', title: 't', description: '', status: 'planning',
    priority: 'P2', creator: 'a', assignee: 'a', createdAt: '2026-07-01',
    completedAt: null, branch: null, base_branch: null, worktree_path: null,
    pr_url: null, subtasks: [], children: [], parent: null,
    projectId: 'p', hasPrd: false, hasDesign: false, hasImplement: false,
    lastActivityAt: '2026-07-01', isArchived: false,
    ...overrides,
  };
}

describe('computeHealth', () => {
  it('green when no stuck tasks', () => {
    const tasks = [
      task({ status: 'completed' }),
      task({ status: 'planning', createdAt: new Date(NOW.getTime() - 3 * DAY).toISOString() }),
    ];
    const h = computeHealth(tasks, NOW);
    expect(h.level).toBe('green');
    expect(h.stuckCount).toBe(0);
    expect(h.label).toBe('无超时');
  });

  it('yellow when 1-2 stuck tasks', () => {
    const tasks = [
      task({ id: '1', status: 'planning', createdAt: new Date(NOW.getTime() - (PLANNING_STUCK_DAYS + 1) * DAY).toISOString() }),
      task({ id: '2', status: 'in_progress', createdAt: new Date(NOW.getTime() - (IN_PROGRESS_STUCK_DAYS + 1) * DAY).toISOString() }),
    ];
    const h = computeHealth(tasks, NOW);
    expect(h.level).toBe('yellow');
    expect(h.stuckCount).toBe(2);
    expect(h.label).toBe('2 个超时');
  });

  it('red when >=3 stuck tasks', () => {
    const tasks = [
      task({ id: '1', status: 'planning', createdAt: new Date(NOW.getTime() - 10 * DAY).toISOString() }),
      task({ id: '2', status: 'planning', createdAt: new Date(NOW.getTime() - 10 * DAY).toISOString() }),
      task({ id: '3', status: 'planning', createdAt: new Date(NOW.getTime() - 10 * DAY).toISOString() }),
    ];
    const h = computeHealth(tasks, NOW);
    expect(h.level).toBe('red');
    expect(h.stuckCount).toBe(3);
  });

  it('archived tasks do not affect health', () => {
    const tasks = [
      task({ status: 'planning', isArchived: true, createdAt: new Date(NOW.getTime() - 100 * DAY).toISOString() }),
    ];
    const h = computeHealth(tasks, NOW);
    expect(h.level).toBe('green');
    expect(h.stuckCount).toBe(0);
  });

  it('planning exactly at threshold is NOT stuck', () => {
    const tasks = [
      task({ status: 'planning', createdAt: new Date(NOW.getTime() - PLANNING_STUCK_DAYS * DAY).toISOString() }),
    ];
    const h = computeHealth(tasks, NOW);
    expect(h.stuckCount).toBe(0);
  });

  it('planning 1 day over threshold IS stuck', () => {
    const tasks = [
      task({ status: 'planning', createdAt: new Date(NOW.getTime() - (PLANNING_STUCK_DAYS + 1) * DAY).toISOString() }),
    ];
    const h = computeHealth(tasks, NOW);
    expect(h.stuckCount).toBe(1);
  });

  it('in_progress exactly at threshold is NOT stuck', () => {
    const tasks = [
      task({ status: 'in_progress', createdAt: new Date(NOW.getTime() - IN_PROGRESS_STUCK_DAYS * DAY).toISOString() }),
    ];
    const h = computeHealth(tasks, NOW);
    expect(h.stuckCount).toBe(0);
  });

  it('completed tasks never count as stuck', () => {
    const tasks = [
      task({ status: 'completed', createdAt: new Date(NOW.getTime() - 365 * DAY).toISOString() }),
    ];
    const h = computeHealth(tasks, NOW);
    expect(h.stuckCount).toBe(0);
  });

  it('empty task list is green', () => {
    const h = computeHealth([], NOW);
    expect(h.level).toBe('green');
    expect(h.stuckCount).toBe(0);
  });
});
