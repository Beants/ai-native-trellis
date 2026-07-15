import type { ProjectHealth } from '@/types/api';

const COLORS: Record<ProjectHealth['level'], string> = {
  green: 'bg-green-500',
  yellow: 'bg-yellow-500',
  red: 'bg-red-500',
};

export function HealthBadge({ health }: { health: ProjectHealth }) {
  return (
    <div className="flex items-center gap-2 text-xs" data-testid={`health-${health.level}`}>
      <span className={`inline-block w-3 h-3 rounded-full ${COLORS[health.level]}`} />
      <span>{health.label}</span>
    </div>
  );
}
