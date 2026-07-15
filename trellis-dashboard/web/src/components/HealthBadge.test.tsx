import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { HealthBadge } from './HealthBadge';
import type { ProjectHealth } from '@/types/api';

describe('HealthBadge', () => {
  it('renders green level', () => {
    const health: ProjectHealth = { level: 'green', stuckCount: 0, label: '无超时' };
    render(<HealthBadge health={health} />);
    expect(screen.getByTestId('health-green')).toBeInTheDocument();
    expect(screen.getByText('无超时')).toBeInTheDocument();
  });

  it('renders yellow level', () => {
    const health: ProjectHealth = { level: 'yellow', stuckCount: 2, label: '2 个超时' };
    render(<HealthBadge health={health} />);
    expect(screen.getByTestId('health-yellow')).toBeInTheDocument();
    expect(screen.getByText('2 个超时')).toBeInTheDocument();
  });

  it('renders red level', () => {
    const health: ProjectHealth = { level: 'red', stuckCount: 5, label: '5 个超时' };
    render(<HealthBadge health={health} />);
    expect(screen.getByTestId('health-red')).toBeInTheDocument();
    expect(screen.getByText('5 个超时')).toBeInTheDocument();
  });
});
