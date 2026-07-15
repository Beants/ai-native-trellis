import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { logger } from '../lib/logger.js';
import type {
  GateResultEvent,
  EvidenceSummary,
  BaselineDiffSummary,
  EvidenceRuntime,
} from '../schemas/types.js';

const MAX_RECENT_EVENTS = 10;

export function parseGateResultJsonl(filePath: string): GateResultEvent[] {
  if (!existsSync(filePath)) return [];
  try {
    const raw = readFileSync(filePath, 'utf-8');
    const events: GateResultEvent[] = [];
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object' && typeof parsed.schema === 'number') {
          events.push(normalizeEvent(parsed));
        }
      } catch {
        logger.warn({ line: trimmed.slice(0, 80) }, 'malformed gate-result.jsonl line, skipping');
      }
    }
    return events;
  } catch {
    return [];
  }
}

function normalizeEvent(raw: Record<string, unknown>): GateResultEvent {
  return {
    ...raw,
    schema: Number(raw.schema ?? 1),
    ts: String(raw.ts ?? ''),
    task: String(raw.task ?? ''),
    phase: (['plan', 'implement', 'check', 'finish'].includes(String(raw.phase))
      ? raw.phase
      : 'check') as GateResultEvent['phase'],
    gate: String(raw.gate ?? ''),
    command: String(raw.command ?? ''),
    status: (['pass', 'fail', 'warn', 'skipped'].includes(String(raw.status))
      ? raw.status
      : 'skipped') as GateResultEvent['status'],
    duration_ms: Number(raw.duration_ms ?? 0),
    hard: Boolean(raw.hard),
    summary: String(raw.summary ?? ''),
    evidence: Array.isArray(raw.evidence) ? raw.evidence.map(String) : [],
    new_failures: Number(raw.new_failures ?? 0),
  } as GateResultEvent;
}

export function summarizeEvidence(events: GateResultEvent[]): EvidenceSummary {
  const summary: EvidenceSummary = {
    total: events.length,
    pass: 0,
    fail: 0,
    warn: 0,
    skipped: 0,
    hardFailures: 0,
    softScars: 0,
    latestAt: null,
    recentEvents: [],
  };

  let latestTs = '';
  for (const ev of events) {
    if (ev.status === 'pass') summary.pass++;
    else if (ev.status === 'fail') summary.fail++;
    else if (ev.status === 'warn') summary.warn++;
    else if (ev.status === 'skipped') summary.skipped++;

    if (ev.hard && ev.status === 'fail') summary.hardFailures++;
    if (!ev.hard && (ev.status === 'warn' || ev.status === 'fail')) summary.softScars++;

    if (ev.ts && ev.ts > latestTs) latestTs = ev.ts;
  }
  summary.latestAt = latestTs || null;

  const sorted = [...events].sort((a, b) => (a.ts < b.ts ? 1 : -1));
  summary.recentEvents = sorted.slice(0, MAX_RECENT_EVENTS);

  return summary;
}

interface BaselineDiffJson {
  schema: number;
  task: string;
  before: string;
  after: string;
  new_failures: string[];
  known_failures: string[];
  resolved_failures?: string[];
  blocking: boolean;
  [key: string]: unknown;
}

interface BaselineSnapshotJson {
  schema: number;
  task: string;
  ts: string;
  commands: Record<string, { command: string; exit_code: number; failures: string[] }>;
  [key: string]: unknown;
}

export function parseBaselineDiff(diffPath: string): BaselineDiffSummary | null {
  if (!existsSync(diffPath)) return null;
  try {
    const raw = JSON.parse(readFileSync(diffPath, 'utf-8')) as BaselineDiffJson;
    const dir = diffPath.slice(0, Math.max(0, diffPath.lastIndexOf('/')));
    const beforePath = join(dir, 'before.json');
    const afterPath = join(dir, 'after.json');
    const beforeAt = readSnapshotTs(beforePath);
    const afterAt = readSnapshotTs(afterPath);

    return {
      blocking: Boolean(raw.blocking),
      newFailures: Array.isArray(raw.new_failures) ? raw.new_failures : [],
      knownFailures: Array.isArray(raw.known_failures) ? raw.known_failures : [],
      resolvedFailures: Array.isArray(raw.resolved_failures) ? raw.resolved_failures : [],
      beforeAt,
      afterAt,
    };
  } catch (err) {
    logger.warn({ err, path: diffPath }, 'failed to parse baseline/diff.json');
    return null;
  }
}

function readSnapshotTs(snapshotPath: string): string | null {
  if (!existsSync(snapshotPath)) return null;
  try {
    const raw = JSON.parse(readFileSync(snapshotPath, 'utf-8')) as BaselineSnapshotJson;
    return raw.ts ?? null;
  } catch {
    return null;
  }
}

export function parseEvidenceRuntime(taskDir: string): EvidenceRuntime {
  const gateResultPath = join(taskDir, 'gate-result.jsonl');
  const diffPath = join(taskDir, 'baseline', 'diff.json');

  const events = parseGateResultJsonl(gateResultPath);
  const evidenceSummary = events.length > 0 ? summarizeEvidence(events) : null;
  const baselineDiff = parseBaselineDiff(diffPath);

  return { evidenceSummary, baselineDiff };
}
