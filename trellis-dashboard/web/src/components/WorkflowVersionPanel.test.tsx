import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WorkflowVersionPanel } from '@/components/WorkflowVersionPanel';
import type { WorkflowVersionStatus } from '@/types/api';

function renderPanel() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <WorkflowVersionPanel projectId="p1" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function mockResponse(body: unknown, ok = true) {
  return new Response(ok ? JSON.stringify(body) : '', {
    status: ok ? 200 : 500,
    headers: { 'Content-Type': 'application/json' },
  });
}

const DRIFTED: { status: WorkflowVersionStatus } = {
  status: {
    projectId: 'p1',
    core: {
      localVersion: '0.6.6',
      latestVersion: '0.7.0',
      versionStatus: 'behind',
      driftFiles: [
        { path: '.trellis/workflow.md', baselineHash: 'a', currentHash: 'b', upstreamHash: null, status: 'modified' },
      ],
      modifiedCount: 1,
    },
    workflow: {
      id: 'tdd',
      source: 'marketplace',
      identifiedBy: 'content-match',
      upstreamReachable: true,
      driftFiles: [
        { path: '.trellis/workflow.md', baselineHash: null, currentHash: 'b', upstreamHash: 'c', status: 'drifted' },
      ],
      driftCount: 1,
    },
    lastSyncAt: '2026-01-01T00:00:00.000Z',
    checkedAt: '2026-01-02T00:00:00.000Z',
    overall: 'workflow-drifted',
  },
};

const CLEAN: { status: WorkflowVersionStatus } = {
  status: {
    projectId: 'p1',
    core: {
      localVersion: '0.6.6',
      latestVersion: '0.6.6',
      versionStatus: 'latest',
      driftFiles: [],
      modifiedCount: 0,
    },
    workflow: {
      id: 'native',
      source: 'native',
      identifiedBy: 'hash-present',
      upstreamReachable: true,
      driftFiles: [],
      driftCount: 0,
    },
    lastSyncAt: null,
    checkedAt: '2026-01-02T00:00:00.000Z',
    overall: 'up-to-date',
  },
};

afterEach(() => vi.restoreAllMocks());

describe('WorkflowVersionPanel', () => {
  it('renders overall badge and drift file paths', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(mockResponse(DRIFTED));
    renderPanel();
    await waitFor(() => {
      expect(screen.getByTestId('workflow-version-panel')).toBeInTheDocument();
    });
    expect(screen.getByText('Workflow 漂移')).toBeInTheDocument();
    // drift path appears in both core and workflow lists
    expect(screen.getAllByText('.trellis/workflow.md').length).toBeGreaterThanOrEqual(1);
  });

  it('renders clean state for native up-to-date', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(mockResponse(CLEAN));
    renderPanel();
    await waitFor(() => {
      expect(screen.getByText('最新')).toBeInTheDocument();
    });
    expect(screen.getByText('无本地修改')).toBeInTheDocument();
  });

  it('renders error on fetch failure', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(mockResponse(null, false));
    renderPanel();
    await waitFor(() => {
      expect(screen.getByText(/错误/)).toBeInTheDocument();
    });
  });
});
