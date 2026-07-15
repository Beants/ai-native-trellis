import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';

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

function withProviders(initial: string) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initial]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('App shell', () => {
  it('renders nav with all 5 tabs', () => {
    withProviders('/');
    expect(screen.getByText('总览')).toBeInTheDocument();
    expect(screen.getByText('任务')).toBeInTheDocument();
    expect(screen.getByText('时间线')).toBeInTheDocument();
    expect(screen.getByText('日志')).toBeInTheDocument();
    expect(screen.getByText('设置')).toBeInTheDocument();
  });

  it('renders Overview page at /', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch({ projects: [], scannedAt: new Date().toISOString() }));
    withProviders('/');
    await waitFor(
      () => {
        expect(screen.getByRole('main')).toBeInTheDocument();
      },
      { timeout: 3000 },
    );
  });

  it('renders All Tasks page at /tasks', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch({ projects: [], scannedAt: new Date().toISOString() }));
    withProviders('/tasks');
    await waitFor(
      () => {
        expect(screen.getByRole('heading', { level: 1, name: '任务' })).toBeInTheDocument();
      },
      { timeout: 3000 },
    );
  });

  it('renders Settings page at /settings', async () => {
    const config = {
      version: 1,
      projects: [],
      multica: { workspacesRoot: '/tmp' },
      refresh: { autoRefresh: true, intervalSeconds: 30 },
      hiddenWorktrees: [],
      marketplace: { source: 'gh:mindfold-ai/marketplace' },
    };
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(config));
    withProviders('/settings');
    await waitFor(
      () => {
        expect(screen.getByRole('heading', { level: 1, name: '设置' })).toBeInTheDocument();
      },
      { timeout: 3000 },
    );
  });

  it('shows refresh control', () => {
    withProviders('/');
    expect(screen.getByTestId('refresh-control')).toBeInTheDocument();
    expect(screen.getByTestId('manual-refresh')).toBeInTheDocument();
    expect(screen.getByTestId('autorefresh-checkbox')).toBeInTheDocument();
  });
});
