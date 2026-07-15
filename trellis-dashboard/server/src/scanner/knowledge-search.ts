/**
 * Cross-project knowledge search (B): keyword search over `.trellis/spec/**`
 * and journal bodies. On-demand `readFileSync` + substring match (no index),
 * mirroring the existing task-prd search style. Results are capped per source
 * by the caller (search route enforces a global 50).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { globSync } from 'glob';
import type { SearchResult } from '../schemas/types.js';

const SNIPPET_RADIUS = 60;
const PER_SOURCE_LIMIT = 20;

function toPosix(p: string): string {
  return p.split(/[\\/]/).join('/');
}

function extractTitle(md: string): string {
  const m = md.match(/^#\s+(.+)$/m);
  return m?.[1]?.trim() ?? '';
}

function makeSnippet(content: string, q: string): string {
  const idx = content.toLowerCase().indexOf(q);
  if (idx < 0) return content.slice(0, 120).trim();
  const start = Math.max(0, idx - SNIPPET_RADIUS);
  const end = Math.min(content.length, idx + q.length + SNIPPET_RADIUS);
  return (start > 0 ? '...' : '') + content.slice(start, end).trim() + (end < content.length ? '...' : '');
}

function searchGlob(
  projectPath: string,
  projectId: string,
  globPattern: string,
  q: string,
  source: 'spec' | 'journal',
): SearchResult[] {
  const out: SearchResult[] = [];
  let matches: string[];
  try {
    matches = globSync(join(projectPath, globPattern));
  } catch {
    return out;
  }
  for (const file of matches) {
    if (out.length >= PER_SOURCE_LIMIT) break;
    let content: string;
    try {
      content = readFileSync(file, 'utf-8');
    } catch {
      continue;
    }
    if (!content.toLowerCase().includes(q)) continue;
    const relPath = toPosix(file.slice(projectPath.length + 1));
    out.push({
      projectId,
      title: extractTitle(content) || relPath,
      source,
      matchedIn: source,
      snippet: makeSnippet(content, q),
      path: relPath,
    });
  }
  return out;
}

/** Keyword search across `.trellis/spec/` markdown bodies. `q` should be lowercased. */
export function searchSpec(projectPath: string, projectId: string, q: string): SearchResult[] {
  return searchGlob(projectPath, projectId, '.trellis/spec/**/*.md', q, 'spec');
}

/** Keyword search across journal files under `.trellis/workspace/`. `q` should be lowercased. */
export function searchJournal(projectPath: string, projectId: string, q: string): SearchResult[] {
  return searchGlob(projectPath, projectId, '.trellis/workspace/*/journal-*.md', q, 'journal');
}
