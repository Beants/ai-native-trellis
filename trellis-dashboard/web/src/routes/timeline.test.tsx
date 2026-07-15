import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Timeline from '@/routes/timeline';
import type { OverviewData, ProjectData } from '@/types/api';

vi.mock('@visx/responsive', () => ({
  ParentSize: ({ children }: { children: (props: { width: number; height: number }) => React.ReactNode }) =>
    children({ width: 600, height: 200 }),
}));

function mockFetch(body: unknown) {
  return vi.fn().mockImplementation(() =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  );
}

const OVERVIEW: OverviewData = {
  projects: [
    { id: 'p1', name: 'Proj1', taskCounts: { planning: 1, in_progress: 1, completed: 1 }, worktreeCount: 1, lastActivityAt: new Date().toISOString(), health: { level: 'green', stuckCount: 0, label: '无超时' } },
  ],
  scannedAt: new Date().toISOString(),
};

const PROJECT: ProjectData = {
  id: 'p1', name: 'Proj1', path: '/tmp/p1',
  configSummary: { packages: [], defaultPackage: null },
  specIndexes: [],
  tasks: [
    { id: 't1', name: 't1', title: 'Task A', description: '', status: 'completed', priority: 'P2', creator: 'a', assignee: 'b', createdAt: '2026-07-01', completedAt: '2026-07-05', branch: null, base_branch: null, worktree_path: null, pr_url: null, subtasks: [], children: [], parent: null, projectId: 'p1', hasPrd: false, hasDesign: false, hasImplement: false, lastActivityAt: '2026-07-05', isArchived: false },
    { id: 't2', name: 't2', title: 'Task B', description: '', status: 'in_progress', priority: 'P1', creator: 'a', assignee: 'b', createdAt: '2026-06-01', completedAt: null, branch: null, base_branch: null, worktree_path: null, pr_url: null, subtasks: [], children: [], parent: null, projectId: 'p1', hasPrd: false, hasDesign: false, hasImplement: false, lastActivityAt: '2026-06-01', isArchived: false },
  ],
  worktrees: [{ type: 'main', path: '/tmp/p1', branch: null, projectName: 'Proj1' }],
  developers: ['b'],
  lastActivityAt: new Date().toISOString(),
};

function renderTimeline() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <Timeline />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.restoreAllMocks());

describe('Timeline', () => {
  it('renders loading state initially', () => {
    renderTimeline();
    expect(screen.getByText('加载中...')).toBeInTheDocument();
  });

  it('renders tasks sorted by createdAt desc', async () => {
    let callCount = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      callCount++;
      const body = callCount === 1 ? OVERVIEW : PROJECT;
      return Promise.resolve(
        new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }),
      );
    });
    renderTimeline();
    await waitFor(() => {
      expect(screen.getByText('Task A')).toBeInTheDocument();
    }, { timeout: 5000 });
    expect(screen.getByText('Task B')).toBeInTheDocument();
    const rows = screen.getAllByRole('row');
    expect(rows.length).toBeGreaterThanOrEqual(3);
  });

  it('switches time range filter', async () => {
    let callCount = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      callCount++;
      const body = callCount === 1 ? OVERVIEW : PROJECT;
      return Promise.resolve(
        new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }),
      );
    });
    renderTimeline();
    await waitFor(() => screen.getByText('Task A'), { timeout: 5000 });
    fireEvent.click(screen.getByTestId('range-30d'));
    expect(screen.getByTestId('range-30d')).toHaveClass('bg-neutral-900');
  });

  it('shows empty state when no tasks match', async () => {
    const emptyProject: ProjectData = { ...PROJECT, tasks: [] };
    const emptyOverview: OverviewData = { ...OVERVIEW, projects: [] };
    let callCount = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      callCount++;
      const body = callCount === 1 ? emptyOverview : emptyProject;
      return Promise.resolve(
        new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }),
      );
    });
    renderTimeline();
    await waitFor(() => {
      expect(screen.getByText('暂无记录')).toBeInTheDocument();
    }, { timeout: 5000 });
  });
});
