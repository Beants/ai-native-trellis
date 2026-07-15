import express from 'express';
import type { Express } from 'express';
import pinoHttp from 'pino-http';
import { logger } from './lib/logger.js';
import { errorHandler } from './lib/error.js';
import { createConfigRouter } from './routes/config.js';
import { createProjectsRouter } from './routes/projects.js';
import { createTasksRouter } from './routes/tasks.js';
import { createScanRouter } from './routes/scan.js';
import { handleSpecRequest } from './routes/spec.js';
import { createSearchRouter } from './routes/search.js';
import { createJournalRouter } from './routes/journal.js';
import { createEvidenceRouter } from './routes/evidence.js';
import { createWorkflowVersionRouter } from './routes/workflow-version.js';
import { loadConfig, saveConfig, ensureConfigDir } from './scanner/config-store.js';
import { IndexCache } from './scanner/index-cache.js';
import { WorkflowVersionCache } from './scanner/workflow-version-cache.js';
import type { Config } from './schemas/types.js';
import { ConfigSchema } from './schemas/types.js';

export interface AppState {
  app: Express;
  cache: IndexCache;
  getConfig: () => Config;
  setConfig: (c: Config) => void;
}

export function createApp(initialConfig?: Partial<Config>): AppState {
  ensureConfigDir();
  let config = initialConfig ? ConfigSchema.parse(initialConfig) : loadConfig();
  const cache = new IndexCache(config);
  const versionCache = new WorkflowVersionCache();

  const getConfig = () => config;
  const setConfig = (c: Config) => {
    config = c;
    versionCache.invalidate();
    if (!initialConfig) saveConfig(c);
  };

  const app: Express = express();
  app.use(express.json());
  app.use(pinoHttp({ logger, autoLogging: false }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, scannedAt: cache.overview().scannedAt });
  });

  app.use('/api/config', createConfigRouter(() => cache, getConfig, setConfig));
  app.use('/api/projects', createProjectsRouter(() => cache));
  app.use('/api/tasks', createTasksRouter(() => cache));
  app.use('/api/search', createSearchRouter(() => cache));
  app.use('/api', createWorkflowVersionRouter(() => cache, getConfig, () => versionCache));
  app.use('/api/journal', createJournalRouter(() => cache));
  app.use('/api', createEvidenceRouter(() => cache));
  app.use('/api', createScanRouter(() => cache));

  app.get('/api/projects/:projectId/spec/:package/:fileName', (req, res, next) => {
    try {
      const result = handleSpecRequest(
        () => cache,
        req.params.projectId!,
        req.params['package']!,
        req.params.fileName!,
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.use(errorHandler);

  return { app, cache, getConfig, setConfig };
}

const DEFAULT_PORT = 3001;
const MAX_PORT = 3010;

function listenWithPortRetry(app: Express, port: number): Promise<import('http').Server> {
  return new Promise((resolve, reject) => {
    const server = app.listen(port, () => {
      logger.info({ port }, 'server listening');
      resolve(server);
    });
    server.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE' && port < MAX_PORT) {
        logger.warn({ port }, 'port in use, retrying');
        resolve(listenWithPortRetry(app, port + 1));
      } else {
        reject(err);
      }
    });
  });
}

async function main() {
  const { app, cache } = createApp();
  await cache.refresh();

  const startPort = process.env.PORT ? Number(process.env.PORT) : DEFAULT_PORT;
  await listenWithPortRetry(app, startPort);
}

if (process.env.NODE_ENV !== 'test' && import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    logger.error({ err }, 'failed to start server');
    process.exit(1);
  });
}

export { listenWithPortRetry };
