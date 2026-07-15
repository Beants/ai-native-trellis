import { Router } from 'express';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execSync } from 'node:child_process';
import type { IndexCache } from '../scanner/index-cache.js';
import { logger } from '../lib/logger.js';

export interface ParsedSession {
  sessionNumber: number;
  title: string;
  date: string;
  task: string;
  branch: string;
  summary: string;
  commitHashes: string[];
  rawMarkdown: string;
}

export interface JournalEntry {
  projectId: string;
  projectName: string;
  developer: string;
  fileName: string;
  fileDate: string;
  content: string;
  lineCount: number;
  sessions: ParsedSession[];
}

export interface MemSession {
  platform: string;
  sessionId: string;
  cwd: string;
  startedAt: string;
  messageCount: number;
}

export interface ActivityItem {
  ts: string;
  kind: 'journal-session' | 'gate-result' | 'task-status' | 'mem-session' | 'channel-event';
  projectId: string;
  projectName: string;
  title: string;
  detail?: string;
  developer?: string;
  taskId?: string;
}

export function createJournalRouter(getCache: () => IndexCache): Router {
  const router = Router();

  router.get('/', (req, res, next) => {
    try {
      const developerFilter = req.query.developer as string | undefined;
      const searchQuery = (req.query.q as string | undefined)?.toLowerCase().trim();
      const noTruncate = req.query.full === 'true';
      const projects = getCache().list();
      const entries: JournalEntry[] = [];

      for (const project of projects) {
        const workspaceDir = join(project.path, '.trellis', 'workspace');
        if (!existsSync(workspaceDir)) continue;

        let developers: string[];
        try {
          developers = readdirSync(workspaceDir, { withFileTypes: true })
            .filter((d) => d.isDirectory())
            .map((d) => d.name);
        } catch { continue; }

        for (const dev of developers) {
          if (developerFilter && dev !== developerFilter) continue;
          const devDir = join(workspaceDir, dev);
          let files: string[];
          try { files = readdirSync(devDir).filter((f) => f.endsWith('.md')); } catch { continue; }

          for (const file of files) {
            const filePath = join(devDir, file);
            try {
              const stat = statSync(filePath);
              const content = readFileSync(filePath, 'utf-8');
              const sessions = parseSessions(content);

              let filteredSessions = sessions;
              if (searchQuery) {
                filteredSessions = sessions.filter((s) =>
                  s.title.toLowerCase().includes(searchQuery) ||
                  s.summary.toLowerCase().includes(searchQuery) ||
                  s.task.toLowerCase().includes(searchQuery)
                );
              }

              entries.push({
                projectId: project.id,
                projectName: project.name,
                developer: dev,
                fileName: file,
                fileDate: stat.mtime.toISOString(),
                content: noTruncate ? content : content.slice(0, 20000),
                lineCount: content.split('\n').length,
                sessions: filteredSessions,
              });
            } catch { }
          }
        }
      }

      entries.sort((a, b) => b.fileDate.localeCompare(a.fileDate));
      res.json({ entries });
    } catch (err) { next(err); }
  });

  router.get('/developers', (_req, res, next) => {
    try {
      const projects = getCache().list();
      const devs: Array<{ developer: string; projectId: string; projectName: string; sessionCount: number; lastActive: string }> = [];

      for (const project of projects) {
        const workspaceDir = join(project.path, '.trellis', 'workspace');
        if (!existsSync(workspaceDir)) continue;
        let developers: string[];
        try { developers = readdirSync(workspaceDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { continue; }

        for (const dev of developers) {
          const devDir = join(workspaceDir, dev);
          let files: string[];
          try { files = readdirSync(devDir).filter((f) => f.endsWith('.md')); } catch { continue; }

          let sessionCount = 0;
          let lastActive = '';
          for (const file of files) {
            try {
              const content = readFileSync(join(devDir, file), 'utf-8');
              sessionCount += (content.match(/^## Session \d+/gm) || []).length;
              const stat = statSync(join(devDir, file));
              if (stat.mtime.toISOString() > lastActive) lastActive = stat.mtime.toISOString();
            } catch { }
          }
          devs.push({ developer: dev, projectId: project.id, projectName: project.name, sessionCount, lastActive });
        }
      }
      res.json({ developers: devs });
    } catch (err) { next(err); }
  });

  router.get('/search', (req, res, next) => {
    try {
      const q = (req.query.q as string || '').toLowerCase().trim();
      if (!q || q.length < 2) { res.json({ results: [] }); return; }

      const projects = getCache().list();
      const results: Array<{ projectId: string; projectName: string; developer: string; sessionNumber: number; title: string; date: string; snippet: string; commitHashes: string[] }> = [];

      for (const project of projects) {
        const workspaceDir = join(project.path, '.trellis', 'workspace');
        if (!existsSync(workspaceDir)) continue;
        let developers: string[];
        try { developers = readdirSync(workspaceDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { continue; }

        for (const dev of developers) {
          const devDir = join(workspaceDir, dev);
          let files: string[];
          try { files = readdirSync(devDir).filter((f) => f.endsWith('.md')); } catch { continue; }

          for (const file of files) {
            try {
              const content = readFileSync(join(devDir, file), 'utf-8');
              const sessions = parseSessions(content);
              for (const s of sessions) {
                const haystack = (s.title + ' ' + s.summary + ' ' + s.task).toLowerCase();
                if (haystack.includes(q)) {
                  const idx = haystack.indexOf(q);
                  const start = Math.max(0, idx - 40);
                  const end = Math.min(s.summary.length, idx + q.length + 60);
                  results.push({
                    projectId: project.id, projectName: project.name, developer: dev,
                    sessionNumber: s.sessionNumber, title: s.title, date: s.date,
                    snippet: s.summary.slice(start, end), commitHashes: s.commitHashes,
                  });
                }
              }
            } catch { }
          }
        }
      }
      results.sort((a, b) => b.date.localeCompare(a.date));
      res.json({ results: results.slice(0, 50) });
    } catch (err) { next(err); }
  });

  router.get('/mem', (req, res, next) => {
    try {
      const cwd = req.query.cwd as string | undefined;
      const cmd = `trellis mem list --json${cwd ? ` --cwd "${cwd}"` : ''} --limit 20`;
      const output = execSync(cmd, { timeout: 5000, encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
      const sessions = JSON.parse(output) as MemSession[];
      res.json({ sessions });
    } catch (err) {
      logger.warn({ err }, 'trellis mem list failed');
      res.json({ sessions: [], error: 'trellis mem unavailable' });
    }
  });

  router.get('/activity', (req, res, next) => {
    try {
      const projectFilter = req.query.project as string | undefined;
      const limit = parseInt(req.query.limit as string || '50', 10);
      const projects = getCache().list().filter((p) => !projectFilter || p.id === projectFilter);
      const items: ActivityItem[] = [];

      for (const project of projects) {
        const workspaceDir = join(project.path, '.trellis', 'workspace');
        if (existsSync(workspaceDir)) {
          try {
            const devs = readdirSync(workspaceDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
            for (const dev of devs) {
              const devDir = join(workspaceDir, dev);
              let files: string[];
              try { files = readdirSync(devDir).filter((f) => f.endsWith('.md')); } catch { continue; }
              for (const file of files) {
                try {
                  const content = readFileSync(join(devDir, file), 'utf-8');
                  for (const s of parseSessions(content)) {
                    items.push({ ts: s.date, kind: 'journal-session', projectId: project.id, projectName: project.name, title: s.title, detail: s.summary.slice(0, 200), developer: dev });
                  }
                } catch { }
              }
            }
          } catch { }
        }

        for (const task of project.tasks) {
          if (task.createdAt) {
            items.push({ ts: task.createdAt, kind: 'task-status', projectId: project.id, projectName: project.name, taskId: task.id, title: `Task created: ${task.title}` });
          }
          if (task.completedAt) {
            items.push({ ts: task.completedAt, kind: 'task-status', projectId: project.id, projectName: project.name, taskId: task.id, title: `Task completed: ${task.title}` });
          }
          const grPath = join(project.path, '.trellis', 'tasks', task.isArchived ? join('archive') : '', task.name, 'gate-result.jsonl');
          try {
            if (existsSync(grPath)) {
              const lines = readFileSync(grPath, 'utf-8').split('\n').filter(Boolean);
              for (const line of lines.slice(-5)) {
                try {
                  const ev = JSON.parse(line);
                  items.push({ ts: ev.ts, kind: 'gate-result', projectId: project.id, projectName: project.name, taskId: task.id, title: `Gate ${ev.gate}: ${ev.status}`, detail: ev.summary });
                } catch { }
              }
            }
          } catch { }
        }
      }

      items.sort((a, b) => b.ts.localeCompare(a.ts));
      res.json({ items: items.slice(0, limit), total: items.length });
    } catch (err) { next(err); }
  });

  router.get('/channels', (_req, res, next) => {
    try {
      const channelsDir = join(`${process.env.HOME}`, '.trellis', 'channels');
      if (!existsSync(channelsDir)) { res.json({ channels: [] }); return; }

      const projects = readdirSync(channelsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
      const channels: Array<{ project: string; channelName: string; eventCount: number; lastEvent: string }> = [];

      for (const proj of projects) {
        const projDir = join(channelsDir, proj);
        let channelDirs: string[];
        try { channelDirs = readdirSync(projDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { continue; }

        for (const ch of channelDirs) {
          const eventsPath = join(projDir, ch, 'events.jsonl');
          if (!existsSync(eventsPath)) continue;
          try {
            const content = readFileSync(eventsPath, 'utf-8');
            const lines = content.split('\n').filter(Boolean);
            let lastEvent = '';
            if (lines.length > 0) {
              try { lastEvent = JSON.parse(lines[lines.length - 1]!).ts || ''; } catch { }
            }
            channels.push({ project: proj, channelName: ch, eventCount: lines.length, lastEvent });
          } catch { }
        }
      }
      res.json({ channels });
    } catch (err) { next(err); }
  });

  return router;
}

function parseSessions(content: string): ParsedSession[] {
  const sessions: ParsedSession[] = [];
  const sessionRegex = /^## Session (\d+): (.+)$/gm;
  const parts = content.split(sessionRegex);

  for (let i = 1; i < parts.length; i += 3) {
    const num = parseInt(parts[i]!, 10);
    const title = (parts[i + 1] || '').trim();
    const body = (parts[i + 2] || '').trim();

    const dateMatch = body.match(/\*\*Date\*\*:\s*(.+)/);
    const taskMatch = body.match(/\*\*Task\*\*:\s*(.+)/);
    const branchMatch = body.match(/\*\*Branch\*\*:\s*`?([^`\n]+)`?/);
    const summaryMatch = body.match(/### Summary\s*\n\n([\s\S]*?)(?=\n###|\n## |$)/);

    const commitHashes: string[] = [];
    const commitRegex = /^\| `([a-f0-9]+)` \|/gm;
    let cm;
    while ((cm = commitRegex.exec(body)) !== null) {
      commitHashes.push(cm[1]!);
    }

    sessions.push({
      sessionNumber: num,
      title,
      date: dateMatch?.[1]?.trim() || '',
      task: taskMatch?.[1]?.trim() || title,
      branch: branchMatch?.[1]?.trim() || '',
      summary: summaryMatch?.[1]?.trim() || '',
      commitHashes,
      rawMarkdown: `## Session ${num}: ${title}\n${body}`,
    });
  }

  return sessions;
}
