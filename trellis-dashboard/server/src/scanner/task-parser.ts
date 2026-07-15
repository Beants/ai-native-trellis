import { readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { globSync } from 'glob';
import { TaskSchema, type Task, type RichTask } from '../schemas/types.js';
import { logger } from '../lib/logger.js';

/**
 * Parse a single task.json file. Returns null on failure (partial JSON,
 * schema mismatch) — caller should skip and continue scanning.
 */
export function parseTaskFile(taskJsonPath: string): Task | null {
  try {
    const raw = readFileSync(taskJsonPath, 'utf-8');
    const json = JSON.parse(raw);
    return TaskSchema.parse(json);
  } catch (err) {
    logger.warn({ path: taskJsonPath, err }, 'failed to parse task.json');
    return null;
  }
}

/**
 * Compute the most recent mtime across the task directory's markdown/json files.
 */
export function computeTaskActivity(taskDir: string): Date {
  try {
    const files = globSync(join(taskDir, '**', '*.{md,json,jsonl}'));
    if (files.length === 0) return new Date(0);
    const mtimes = files.map((f) => {
      try {
        return statSync(f).mtimeMs;
      } catch {
        return 0;
      }
    });
    return new Date(Math.max(...mtimes));
  } catch {
    return new Date(0);
  }
}

/**
 * Parse a task directory into a RichTask, attaching metadata flags.
 */
export function parseTask(taskDir: string, projectId: string, isArchived: boolean): RichTask | null {
  const taskJsonPath = join(taskDir, 'task.json');
  if (!existsSync(taskJsonPath)) return null;

  const task = parseTaskFile(taskJsonPath);
  if (!task) return null;

  return {
    ...task,
    projectId,
    hasPrd: existsSync(join(taskDir, 'prd.md')),
    hasDesign: existsSync(join(taskDir, 'design.md')),
    hasImplement: existsSync(join(taskDir, 'implement.md')),
    lastActivityAt: computeTaskActivity(taskDir),
    isArchived,
  };
}
