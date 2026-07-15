import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { HealthTrendChart } from './HealthTrendChart';
import type { RichTask } from '@/types/api';

vi.mock('@visx/responsive', () => ({
  ParentSize: ({ children }: { children: (props: { width: number; height: number }) => React.ReactNode }) =>
    children({ width: 600, height: 200 }),
}));

function makeTask(overrides: Partial<RichTask>): RichTask {
  return {
    id: 't', name: 't', title: 't', description: '', status: 'completed',
    priority: 'P2', creator: 'a', assignee: 'a', createdAt: '2026-06-01',
    completedAt: '2026-06-05', branch: null, base_branch: null, worktree_path: null,
    pr_url: null, subtasks: [], children: [], parent: null,
    projectId: 'p', hasPrd: false, hasDesign: false, hasImplement: false,
    lastActivityAt: '2026-06-05', isArchived: false,
    ...overrides,
  };
}

describe('HealthTrendChart', () => {
  it('renders chart container with svg', () => {
    const tasks = [makeTask({ createdAt: '2026-06-01', completedAt: '2026-06-05' })];
    render(<HealthTrendChart tasks={tasks} />);
    expect(screen.getByTestId('health-trend-chart')).toBeInTheDocument();
    expect(screen.getByText(/汇总趋势/)).toBeInTheDocument();
  });

  it('shows empty state when no tasks', () => {
    render(<HealthTrendChart tasks={[]} />);
    expect(screen.getByText('暂无趋势数据')).toBeInTheDocument();
  });

  it('renders project name when provided', () => {
    const tasks = [makeTask({ createdAt: '2026-06-01', completedAt: '2026-06-05' })];
    render(<HealthTrendChart tasks={tasks} projectName="MyProject" />);
    expect(screen.getByText(/MyProject.*趋势/)).toBeInTheDocument();
  });

  it('renders multiple periods from tasks spanning different dates', () => {
    const tasks = [
      makeTask({ id: '1', createdAt: '2026-05-01', completedAt: '2026-05-10' }),
      makeTask({ id: '2', createdAt: '2026-06-01', completedAt: '2026-06-10' }),
      makeTask({ id: '3', createdAt: '2026-07-01', completedAt: '2026-07-10' }),
    ];
    const { container } = render(<HealthTrendChart tasks={tasks} />);
    const textElements = container.querySelectorAll('text');
    const found = Array.from(textElements).some((e) => e.textContent?.includes('2026-05'));
    expect(found, 'should contain 2026-05 label').toBe(true);
  });
});
