import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from '../App';
import { useUiStore } from '../stores';

function renderApp() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(qc, 'invalidateQueries');
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { invalidate };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('RefreshControl', () => {
  beforeEach(() => {
    useUiStore.setState({ autoRefresh: true, intervalSeconds: 30 });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ projects: [], scannedAt: new Date().toISOString() }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  });

  it('renders auto-refresh state', () => {
    renderApp();
    const checkbox = screen.getByTestId('autorefresh-checkbox') as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
    expect(screen.getByText(/30s/)).toBeInTheDocument();
  });

  it('toggleAutoRefresh flips the checkbox', () => {
    renderApp();
    const checkbox = screen.getByTestId('autorefresh-checkbox') as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(false);
    expect(useUiStore.getState().autoRefresh).toBe(false);
  });

  it('manual refresh button calls invalidateQueries', () => {
    const { invalidate } = renderApp();
    fireEvent.click(screen.getByTestId('manual-refresh'));
    expect(invalidate).toHaveBeenCalled();
  });

  it('intervalSeconds change reflects in label', () => {
    useUiStore.setState({ autoRefresh: true, intervalSeconds: 10 });
    renderApp();
    expect(screen.getByText(/10s/)).toBeInTheDocument();
  });

  it('when autoRefresh=false, label still shows interval but unchecked', () => {
    useUiStore.setState({ autoRefresh: false, intervalSeconds: 60 });
    renderApp();
    const checkbox = screen.getByTestId('autorefresh-checkbox') as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    expect(screen.getByText(/60s|off/)).toBeInTheDocument();
  });
});
