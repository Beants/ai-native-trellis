import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import TaskDetail from '@/routes/task-detail';
import type { TaskDetail as TaskDetailData } from '@/types/api';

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

function renderWithRoute(initial: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initial]}>
        <Routes>
          <Route path="/tasks/:projectId/:taskId" element={<TaskDetail />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.restoreAllMocks());

const DATA: TaskDetailData = {
  task: {
    id: 't1', name: 't1', title: 'A Task Title', description: '', status: 'in_progress',
    priority: 'P1', creator: 'a', assignee: 'bob', createdAt: '2026-06-01',
    completedAt: null, branch: 'feat/x', base_branch: 'main', worktree_path: null,
    pr_url: 'https://example.com/pull/1', subtasks: ['t2'], children: [], parent: null,
    projectId: 'proj1', hasPrd: true, hasDesign: true, hasImplement: false,
    lastActivityAt: new Date().toISOString(), isArchived: false,
  },
  taskDir: '/tmp/proj1/.trellis/tasks/t1',
  prd: '# Title\n\nbody',
  design: '# Design\n\nplan',
  implement: null,
};

describe('TaskDetail', () => {
  it('renders task title and metadata', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(DATA));
    renderWithRoute("/tasks/proj1/t1");
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'A Task Title' })).toBeInTheDocument();
    });
    expect(screen.getByText(/bob/)).toBeInTheDocument();
    expect(screen.getByText(/feat\/x/)).toBeInTheDocument();
  });

  it('links to PR URL', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(DATA));
    renderWithRoute("/tasks/proj1/t1");
    await waitFor(() => screen.getByRole('heading', { level: 1, name: 'A Task Title' }));
    const links = screen.getAllByRole('link');
    const prLink = links.find(l => l.getAttribute('href') === 'https://example.com/pull/1');
    expect(prLink).toBeTruthy();
    expect(prLink).toHaveAttribute('href', 'https://example.com/pull/1');
  });

  it('shows prd by default, switches to design tab', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(DATA));
    renderWithRoute("/tasks/proj1/t1");
    await waitFor(() => screen.getByRole('heading', { level: 1, name: 'A Task Title' }));
    expect(screen.getByText(/需求/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /设计/ }));
  });

  it('renders subtask links', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(DATA));
    renderWithRoute('/tasks/proj1/t1');
    await waitFor(() => screen.getByRole('heading', { level: 1, name: 'A Task Title' }));
    expect(screen.getByText('t2')).toBeInTheDocument();
  });

  it('renders task directory with copy button', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(DATA));
    renderWithRoute('/tasks/proj1/t1');
    await waitFor(() => screen.getByRole('heading', { level: 1, name: 'A Task Title' }));
    expect(screen.getByText('/tmp/proj1/.trellis/tasks/t1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '复制' })).toBeInTheDocument();
  });
});
