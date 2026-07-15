import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GanttChart } from './GanttChart';
import type { RichTask } from '@/types/api';

function makeTask(overrides: Partial<RichTask>): RichTask {
  return {
    id: 't', name: 't', title: 'Task', description: '', status: 'completed',
    priority: 'P2', creator: 'a', assignee: 'a', createdAt: '2026-06-01',
    completedAt: '2026-06-05', branch: null, base_branch: null, worktree_path: null,
    pr_url: null, subtasks: [], children: [], parent: null,
    projectId: 'p1', hasPrd: false, hasDesign: false, hasImplement: false,
    lastActivityAt: '2026-06-05', isArchived: false,
    ...overrides,
  };
}

describe('GanttChart', () => {
  it('renders chart container with svg', () => {
    const tasks = [makeTask({})];
    render(<GanttChart tasks={tasks} />);
    expect(screen.getByTestId('gantt-chart')).toBeInTheDocument();
  });

  it('shows empty state when no tasks', () => {
    render(<GanttChart tasks={[]} />);
    expect(screen.getByText('暂无甘特图数据')).toBeInTheDocument();
  });

  it('renders bars for tasks as rect elements', () => {
    const tasks = [
      makeTask({ id: '1', status: 'planning', projectId: 'projA' }),
      makeTask({ id: '2', status: 'in_progress', projectId: 'projA' }),
      makeTask({ id: '3', status: 'completed', projectId: 'projB' }),
    ];
    const { container } = render(<GanttChart tasks={tasks} />);
    const rects = container.querySelectorAll('rect:not([fill="white"])');
    expect(rects.length).toBeGreaterThanOrEqual(3);
  });

  it('groups tasks by project as separate cards', () => {
    const tasks = [
      makeTask({ id: '1', projectId: 'projA' }),
      makeTask({ id: '2', projectId: 'projB' }),
    ];
    const { container } = render(<GanttChart tasks={tasks} />);
    const cardA = container.querySelector('[data-testid="project-gantt-projA"]');
    const cardB = container.querySelector('[data-testid="project-gantt-projB"]');
    expect(cardA, 'should have projA card').toBeTruthy();
    expect(cardB, 'should have projB card').toBeTruthy();
  });
});
