import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import SpecDetail from '@/routes/spec-detail';
import type { SpecContent } from '@/lib/api';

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

const SPEC: SpecContent = {
  projectId: 'p1',
  package: 'guides',
  fileName: 'index.md',
  content: '# Spec Title\n\nsome content',
  filePath: '/tmp/.trellis/spec/guides/index.md',
};

function renderSpecDetail() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/projects/p1/spec/guides/index.md']}>
        <Routes>
          <Route path="/projects/:projectId/spec/:package/:fileName" element={<SpecDetail />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.restoreAllMocks());

describe('SpecDetail', () => {
  it('renders loading state initially', () => {
    renderSpecDetail();
    expect(screen.getByText('加载中...')).toBeInTheDocument();
  });

  it('renders spec content with markdown viewer', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(SPEC));
    renderSpecDetail();
    await waitFor(() => {
      expect(screen.getByText('/tmp/.trellis/spec/guides/index.md')).toBeInTheDocument();
    }, { timeout: 5000 });
  });

  it('shows error on fetch failure', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      Promise.resolve(new Response('Not Found', { status: 404 })),
    );
    renderSpecDetail();
    await waitFor(() => {
      expect(screen.getByText(/错误：/)).toBeInTheDocument();
    }, { timeout: 5000 });
  });
});
