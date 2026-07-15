import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ProjectDetail from '@/routes/project-detail';
import type { ProjectData } from '@/types/api';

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
          <Route path="/projects/:projectId" element={<ProjectDetail />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.restoreAllMocks());

const PROJECT: ProjectData = {
  id: 'proj1',
  name: 'ProjOne',
  path: '/tmp/proj1',
  configSummary: { packages: ['frontend', 'backend'], defaultPackage: 'frontend' },
  specIndexes: [
    { package: 'guides', title: 'Guides', entries: [{ title: 'Code Reuse', path: '/tmp/x.md', description: 'desc' }] },
  ],
  tasks: [
    {
      id: 't1', name: 't1', title: 'Task One', description: '', status: 'in_progress',
      priority: 'P1', creator: 'a', assignee: 'b', createdAt: '2026-06-01',
      completedAt: null, branch: null, base_branch: 'main', worktree_path: null,
      pr_url: null, subtasks: [], children: [], parent: null,
      projectId: 'proj1', hasPrd: true, hasDesign: false, hasImplement: false,
      lastActivityAt: new Date().toISOString(), isArchived: false,
    },
  ],
  worktrees: [
    { type: 'main', path: '/tmp/proj1', branch: null, projectName: 'ProjOne' },
    { type: 'orca', path: '/tmp/wt1', branch: 'feature/x', projectName: 'ProjOne' },
  ],
  developers: ['alice'],
  lastActivityAt: new Date().toISOString(),
};

describe('ProjectDetail', () => {
  it('renders project name and path', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(PROJECT));
    renderWithRoute("/projects/proj1");
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'ProjOne' })).toBeInTheDocument();
    });
    expect(screen.getByText('/tmp/proj1')).toBeInTheDocument();
  });

  it('defaults to tasks tab showing task list', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(PROJECT));
    renderWithRoute("/projects/proj1");
    await waitFor(() => {
      expect(screen.getByText('Task One')).toBeInTheDocument();
    });
  });

  it('switches to spec tab', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(PROJECT));
    renderWithRoute("/projects/proj1");
    await waitFor(() => screen.getByRole('heading', { name: 'ProjOne' }));
    fireEvent.click(screen.getByRole('button', { name: '规格' }));
    expect(screen.getByText('Code Reuse')).toBeInTheDocument();
  });

  it('switches to config tab showing packages', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(PROJECT));
    renderWithRoute("/projects/proj1");
    await waitFor(() => screen.getByRole('heading', { name: 'ProjOne' }));
    fireEvent.click(screen.getByRole('button', { name: '配置' }));
    expect(screen.getByText(/frontend, backend/)).toBeInTheDocument();
  });

  it('switches to worktrees tab listing main + orca', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(PROJECT));
    renderWithRoute("/projects/proj1");
    await waitFor(() => screen.getByRole('heading', { name: 'ProjOne' }));
    fireEvent.click(screen.getByRole('button', { name: 'Worktree' }));
    expect(screen.getByText('feature/x')).toBeInTheDocument();
  });
});
