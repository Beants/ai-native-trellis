import { statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { globSync } from 'glob';

/**
 * Compute the project-wide last activity timestamp by scanning all
 * markdown/json files under `.trellis/tasks/` (non-recursively into archive
 * only — archive counts too).
 */
export function computeProjectActivity(tasksDir: string): Date {
  if (!existsSync(tasksDir)) return new Date(0);
  try {
    const files = globSync(join(tasksDir, '**', '*.{md,json,jsonl}'));
    if (files.length === 0) return new Date(0);
    let max = 0;
    for (const f of files) {
      try {
        const m = statSync(f).mtimeMs;
        if (m > max) max = m;
      } catch {
        // ignore
      }
    }
    return new Date(max);
  } catch {
    return new Date(0);
  }
}
