#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..', 'fixtures', 'perf-project', '.trellis');
mkdirSync(join(ROOT, 'tasks'), { recursive: true });
mkdirSync(join(ROOT, 'tasks', 'archive'), { recursive: true });

const TOTAL = 1000;
const STATUSES = ['planning', 'in_progress', 'completed'] as const;
const PRIORITIES = ['P0', 'P1', 'P2', 'P3'] as const;

for (let i = 0; i < TOTAL; i++) {
  const status = STATUSES[i % STATUSES.length]!;
  const priority = PRIORITIES[i % PRIORITIES.length]!;
  const dir = join(ROOT, 'tasks', `${String(i).padStart(4, '0')}-task-${i}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'task.json'),
    JSON.stringify({
      id: `task-${i}`,
      name: `task-${i}`,
      title: `Task #${i} - ${status} ${priority}`,
      description: `Generated fixture task #${i}`,
      status,
      priority,
      creator: 'perf-fixture',
      assignee: i % 2 === 0 ? 'alice' : 'bob',
      createdAt: '2026-06-01',
      completedAt: status === 'completed' ? '2026-06-10' : null,
      branch: null,
      base_branch: 'main',
      worktree_path: null,
      pr_url: null,
      subtasks: [],
      children: [],
      parent: null,
    }),
    'utf-8',
  );
  writeFileSync(join(dir, 'prd.md'), `# Task #${i}\n\nBody for task ${i}.\n`, 'utf-8');
}

writeFileSync(
  join(ROOT, '.developer'),
  'name=perf-fixture\ninitialized_at=2026-07-05T00:00:00.000000\n',
  'utf-8',
);
writeFileSync(join(ROOT, 'config.yaml'), '# Trellis Configuration\n', 'utf-8');
mkdirSync(join(ROOT, 'spec'), { recursive: true });
mkdirSync(join(ROOT, 'workspace', 'perf-fixture'), { recursive: true });
writeFileSync(join(ROOT, 'workspace', 'perf-fixture', 'journal-1.md'), '# Journal\n', 'utf-8');

console.log(`Generated ${TOTAL} tasks at ${ROOT}`);
