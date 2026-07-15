import type { RichTask } from '../schemas/types.js';

export const PLANNING_STUCK_DAYS = 7;
export const IN_PROGRESS_STUCK_DAYS = 14;

export type HealthLevel = 'green' | 'yellow' | 'red';

export interface ProjectHealth {
  level: HealthLevel;
  stuckCount: number;
  label: string;
}

const MS_PER_DAY = 86_400_000;

export function computeHealth(tasks: RichTask[], now: Date = new Date()): ProjectHealth {
  const stuckCount = tasks.filter((t) => !t.isArchived && isStuck(t, now)).length;
  const level: HealthLevel = stuckCount === 0 ? 'green' : stuckCount <= 2 ? 'yellow' : 'red';
  return {
    level,
    stuckCount,
    label: stuckCount === 0 ? '无超时' : `${stuckCount} 个超时`,
  };
}

function isStuck(task: RichTask, now: Date): boolean {
  const ageDays = (now.getTime() - new Date(task.createdAt).getTime()) / MS_PER_DAY;
  if (task.status === 'planning') return ageDays > PLANNING_STUCK_DAYS;
  if (task.status === 'in_progress') return ageDays > IN_PROGRESS_STUCK_DAYS;
  return false;
}
