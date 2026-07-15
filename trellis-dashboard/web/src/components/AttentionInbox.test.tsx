import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AttentionInbox } from './AttentionInbox';
import type { AttentionResponse } from '@/types/api';

vi.mock('@/lib/api', () => ({
  api: {
    getAttention: vi.fn(),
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

describe('AttentionInbox', () => {
  it('shows empty state CTA when no items', async () => {
    vi.mocked(api.getAttention).mockResolvedValue({ items: [], count: 0 });
    renderWithProviders(<AttentionInbox />);
    expect(await screen.findByText('全部就绪')).toBeInTheDocument();
  });

  it('renders critical items with correct styling', async () => {
    vi.mocked(api.getAttention).mockResolvedValue({
      items: [
        { severity: 'critical', kind: 'gate-failure', projectId: 'p1', taskId: 't1', title: 'Task 1: 2 hard gate failures' },
        { severity: 'warning', kind: 'stale-task', projectId: 'p1', taskId: 't2', title: 'Task 2: stale' },
      ],
      count: 2,
    });
    renderWithProviders(<AttentionInbox />);
    expect(await screen.findByText('Task 1: 2 hard gate failures')).toBeInTheDocument();
    expect(screen.getByText('Task 2: stale')).toBeInTheDocument();
    expect(screen.getByText('门禁失败')).toBeInTheDocument();
    expect(screen.getByText('超时任务')).toBeInTheDocument();
  });

  it('shows count in header', async () => {
    vi.mocked(api.getAttention).mockResolvedValue({
      items: [
        { severity: 'warning', kind: 'stale-task', projectId: 'p1', title: 'stale task' },
      ],
      count: 1,
    });
    renderWithProviders(<AttentionInbox />);
    expect(await screen.findByText(/注意力收件箱 \(1\)/)).toBeInTheDocument();
  });
});
