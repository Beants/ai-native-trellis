import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { EvidencePanel } from './EvidencePanel';

vi.mock('@/lib/api', () => ({
  api: {
    getTaskEvidence: vi.fn(),
    getTaskReadiness: vi.fn(),
  },
}));

import { api } from '@/lib/api';

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('EvidencePanel', () => {
  it('shows empty state when no evidence files', async () => {
    vi.mocked(api.getTaskEvidence).mockResolvedValue({ taskId: 't1', evidenceSummary: null, baselineDiff: null });
    vi.mocked(api.getTaskReadiness).mockResolvedValue({
      taskId: 't1',
      readiness: { status: null, sourceIndexReady: false, prdReady: false, designReady: false, implementReady: false, selfCheckPassed: false, specFreezeConfirmed: false },
    });
    renderWithProviders(<EvidencePanel projectId="p1" taskId="t1" />);
    expect(await screen.findByText('该任务暂无证据文件')).toBeInTheDocument();
  });

  it('renders evidence summary with pass/fail counts', async () => {
    vi.mocked(api.getTaskEvidence).mockResolvedValue({
      taskId: 't1',
      evidenceSummary: {
        total: 5, pass: 3, fail: 1, warn: 1, skipped: 0,
        hardFailures: 1, softScars: 1, latestAt: '2026-07-08T12:00:00Z',
        recentEvents: [
          { schema: 1, ts: '2026-07-08T12:00:00Z', task: 't1', phase: 'check', gate: 'test', command: 'pnpm test', status: 'pass', duration_ms: 100, hard: true, summary: 'all tests pass', evidence: [], new_failures: 0 },
        ],
      },
      baselineDiff: null,
    });
    vi.mocked(api.getTaskReadiness).mockResolvedValue({
      taskId: 't1',
      readiness: { status: 'spec_frozen', sourceIndexReady: true, prdReady: true, designReady: true, implementReady: true, selfCheckPassed: true, specFreezeConfirmed: true },
    });
    renderWithProviders(<EvidencePanel projectId="p1" taskId="t1" />);
    expect(await screen.findByText('证据摘要')).toBeInTheDocument();
    expect(screen.getByText('3', { exact: false })).toBeInTheDocument();
  });

  it('shows blocking diff warning when baseline regression', async () => {
    vi.mocked(api.getTaskEvidence).mockResolvedValue({
      taskId: 't1',
      evidenceSummary: null,
      baselineDiff: {
        blocking: true,
        newFailures: ['[typecheck] src/new.ts:1:1 - error TS2345'],
        knownFailures: [],
        resolvedFailures: [],
        beforeAt: '2026-07-08T10:00:00Z',
        afterAt: '2026-07-08T11:00:00Z',
      },
    });
    vi.mocked(api.getTaskReadiness).mockResolvedValue({
      taskId: 't1',
      readiness: { status: null, sourceIndexReady: false, prdReady: false, designReady: false, implementReady: false, selfCheckPassed: false, specFreezeConfirmed: false },
    });
    renderWithProviders(<EvidencePanel projectId="p1" taskId="t1" />);
    expect(await screen.findByText(/阻断/)).toBeInTheDocument();
  });

  it('shows readiness badge with frozen state', async () => {
    vi.mocked(api.getTaskEvidence).mockResolvedValue({ taskId: 't1', evidenceSummary: null, baselineDiff: null });
    vi.mocked(api.getTaskReadiness).mockResolvedValue({
      taskId: 't1',
      readiness: { status: 'spec_frozen', sourceIndexReady: true, prdReady: true, designReady: true, implementReady: true, selfCheckPassed: true, specFreezeConfirmed: true },
    });
    renderWithProviders(<EvidencePanel projectId="p1" taskId="t1" />);
    expect(await screen.findByText('已冻结')).toBeInTheDocument();
  });
});
