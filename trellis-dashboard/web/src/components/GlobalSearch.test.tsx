import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GlobalSearch } from '@/components/GlobalSearch';
import type { SearchResult } from '@/types/api';

const RESULTS: SearchResult[] = [
  { projectId: 'p1', taskId: 't1', title: 'Task evidence', status: 'in_progress', source: 'task', matchedIn: 'title', snippet: 'evidence in task' },
  { projectId: 'p1', title: 'Spec evidence', source: 'spec', matchedIn: 'spec', snippet: 'evidence in spec', path: '.trellis/spec/guides/index.md' },
  { projectId: 'p1', title: 'Journal evidence', source: 'journal', matchedIn: 'journal', snippet: 'evidence in journal', path: '.trellis/workspace/xu/journal-1.md' },
];

function mockResults(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

function renderSearch() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <GlobalSearch />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.restoreAllMocks());

describe('GlobalSearch', () => {
  it('groups results by source', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(mockResults({ results: RESULTS }));
    renderSearch();
    fireEvent.change(screen.getByPlaceholderText(/搜索/), { target: { value: 'evidence' } });
    await waitFor(() => {
      expect(screen.getByText('任务 · 1')).toBeInTheDocument();
    });
    expect(screen.getByText('规格 · 1')).toBeInTheDocument();
    expect(screen.getByText('日志 · 1')).toBeInTheDocument();
  });

  it('switches source filter without crashing', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(mockResults({ results: [RESULTS[1]!] }));
    renderSearch();
    fireEvent.change(screen.getByPlaceholderText(/搜索/), { target: { value: 'evidence' } });
    await waitFor(() => expect(screen.getByText('规格 · 1')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: '规格' }));
    expect(screen.getByTestId('search-filters')).toBeInTheDocument();
  });

  it('shows no-match message', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(mockResults({ results: [] }));
    renderSearch();
    fireEvent.change(screen.getByPlaceholderText(/搜索/), { target: { value: 'evidence' } });
    await waitFor(() => {
      expect(screen.getByText('无匹配结果')).toBeInTheDocument();
    });
  });
});
