import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Overview from '@/routes/overview';
import type { OverviewData, ProjectData } from '@/types/api';

function makeOverviewMock(overview: OverviewData, projectDetails?: Record<string, ProjectData>) {
  return vi.fn().mockImplementation((input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();
    const body = url.includes('/api/projects/') && !url.endsWith('/api/projects')
      ? (projectDetails?.[url.split('/').pop() ?? ''] ?? null)
      : overview;
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  });
}

function renderWith(qc: QueryClient, initial: string, ui: React.ReactNode) {
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initial]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Overview', () => {
  it('renders loading state initially', () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderWith(qc, '/', <Overview />);
    expect(screen.getByText('加载中...')).toBeInTheDocument();
  });

  it('renders empty state when no projects', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      makeOverviewMock({ projects: [], scannedAt: new Date().toISOString() } satisfies OverviewData),
    );
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderWith(qc, '/', <Overview />);
    await waitFor(() => {
      expect(screen.getByText(/添加项目/)).toBeInTheDocument();
    });
  });

  it('renders project card with task counts', async () => {
    const overview: OverviewData = {
      projects: [
        {
          id: 'proj1',
          name: 'Project One',
          taskCounts: { planning: 2, in_progress: 3, completed: 5 },
          worktreeCount: 2,
          lastActivityAt: new Date().toISOString(),
          health: { level: 'green', stuckCount: 0, label: '无超时' },
        },
      ],
      scannedAt: new Date().toISOString(),
    };
    const projectDetail: ProjectData = {
      id: 'proj1', name: 'Project One', path: '/tmp/p1',
      configSummary: { packages: [], defaultPackage: null },
      specIndexes: [],
      tasks: [],
      worktrees: [{ type: 'main', path: '/tmp/p1', branch: null, projectName: 'Project One' }],
      developers: [],
      lastActivityAt: new Date().toISOString(),
    };
    vi.spyOn(globalThis, 'fetch').mockImplementation(makeOverviewMock(overview, { proj1: projectDetail }));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderWith(qc, '/', <Overview />);
    await waitFor(() => {
      expect(screen.getByText('Project One')).toBeInTheDocument();
    });
  });

  it('shows scan error when present', async () => {
    const overview: OverviewData = {
      projects: [
        {
          id: 'bad',
          name: 'Bad Project',
          taskCounts: { planning: 0, in_progress: 0, completed: 0 },
          worktreeCount: 0,
          lastActivityAt: new Date(0).toISOString(),
          scanError: '.trellis/ not found',
          health: { level: 'green', stuckCount: 0, label: '无超时' },
        },
      ],
      scannedAt: new Date().toISOString(),
    };
    const projectDetail: ProjectData = {
      id: 'bad', name: 'Bad Project', path: '/tmp/bad',
      configSummary: { packages: [], defaultPackage: null },
      specIndexes: [], tasks: [],
      worktrees: [{ type: 'main', path: '/tmp/bad', branch: null, projectName: 'Bad Project' }],
      developers: [], lastActivityAt: new Date(0).toISOString(),
      scanError: '.trellis/ not found',
    };
    vi.spyOn(globalThis, 'fetch').mockImplementation(makeOverviewMock(overview, { bad: projectDetail }));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderWith(qc, '/', <Overview />);
    await waitFor(() => {
      expect(screen.getByText(/.trellis\/ not found/)).toBeInTheDocument();
    });
  });

  it('renders error message on fetch failure', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      Promise.resolve(new Response('Internal Error', { status: 500 })),
    );
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderWith(qc, '/', <Overview />);
    await waitFor(() => {
      expect(screen.getByText(/错误：/i)).toBeInTheDocument();
    });
  });
});
