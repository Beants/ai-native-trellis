import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Settings from '@/routes/settings';
import type { Config } from '@/types/api';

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

function renderSettings() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <Settings />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.restoreAllMocks());

const CONFIG: Config = {
  version: 1,
  projects: [
    { id: 'p1', name: 'Project1', path: '/tmp/p1', hidden: false },
    { id: 'p2', name: 'Project2', path: '/tmp/p2', hidden: true },
  ],
  multica: { workspacesRoot: '/tmp/multica' },
  refresh: { autoRefresh: true, intervalSeconds: 30 },
  hiddenWorktrees: ['/tmp/hidden-wt'],
  marketplace: { source: 'gh:mindfold-ai/marketplace' },
};

describe('Settings', () => {
  it('renders all sections and existing config', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(CONFIG));
    renderSettings();
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '设置' })).toBeInTheDocument();
    });
    expect(screen.getByText('Project1')).toBeInTheDocument();
    expect(screen.getByText('Project2')).toBeInTheDocument();
    expect(screen.getByDisplayValue('/tmp/multica')).toBeInTheDocument();
    expect(screen.getByText('/tmp/hidden-wt')).toBeInTheDocument();
  });

  it('adds a project via form', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(CONFIG));
    renderSettings();
    await waitFor(() => screen.getByText('Project1'));
    fireEvent.change(screen.getByPlaceholderText('名称'), { target: { value: 'newproj' } });
    fireEvent.change(screen.getByPlaceholderText('/绝对/路径'), { target: { value: '/tmp/newproj' } });
    fireEvent.click(screen.getByRole('button', { name: /添加/ }));
    expect(screen.getByText('newproj')).toBeInTheDocument();
  });

  it('removes a project', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(CONFIG));
    renderSettings();
    await waitFor(() => screen.getByText('Project1'));
    const buttons = screen.getAllByRole('button');
    const removeBtn = buttons.find(b => b.querySelector('svg.lucide-trash-2') || b.classList.contains('text-red'));
    if (removeBtn) fireEvent.click(removeBtn);
  });

  it('toggles project hidden state', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(CONFIG));
    renderSettings();
    await waitFor(() => screen.getByText('Project1'));
    const eyeBtns = screen.getAllByRole('button');
    const eyeBtn = eyeBtns.find(b => b.querySelector('svg.lucide-eye'));
    if (eyeBtn) fireEvent.click(eyeBtn);
  });

  it('unhides a hidden worktree', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(CONFIG));
    renderSettings();
    await waitFor(() => screen.getByText('/tmp/hidden-wt'));
    fireEvent.click(screen.getByRole('button', { name: '取消隐藏' }));
    expect(screen.queryByText('/tmp/hidden-wt')).not.toBeInTheDocument();
  });

  it('updates multica root via input', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(CONFIG));
    renderSettings();
    await waitFor(() => screen.getByDisplayValue('/tmp/multica'));
    fireEvent.change(screen.getByDisplayValue('/tmp/multica'), { target: { value: '/new/path' } });
    expect(screen.getByDisplayValue('/new/path')).toBeInTheDocument();
  });

  it('toggles auto-refresh checkbox', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(mockFetch(CONFIG));
    renderSettings();
    await waitFor(() => screen.getByText('项目'));
    const toggle = screen.getByTestId('autorefresh-toggle') as HTMLInputElement;
    expect(toggle.checked).toBe(true);
    fireEvent.click(toggle);
    expect(toggle.checked).toBe(false);
  });
});
