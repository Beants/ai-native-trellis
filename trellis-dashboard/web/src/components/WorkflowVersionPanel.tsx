import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, CheckCircle2, Pencil, FileMinus, ArrowUpCircle, CircleHelp } from 'lucide-react';
import { api } from '@/lib/api';
import { formatRelativeTime } from '@/lib/format';
import type { WorkflowVersionStatus, FileDrift } from '@/types/api';

const cn = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

const OVERALL: Record<WorkflowVersionStatus['overall'], { label: string; cls: string }> = {
  'up-to-date': { label: '最新', cls: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' },
  'core-modified': { label: '核心已改', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' },
  'workflow-drifted': { label: 'Workflow 漂移', cls: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400' },
  behind: { label: '版本落后', cls: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' },
  unknown: { label: '未知', cls: 'bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400' },
};

const VERSION_CLS: Record<string, string> = {
  latest: 'text-green-600 dark:text-green-400',
  behind: 'text-blue-600 dark:text-blue-400',
  ahead: 'text-neutral-500',
  unknown: 'text-neutral-400',
};

function StatusIcon({ status }: { status: FileDrift['status'] }) {
  if (status === 'modified' || status === 'drifted') return <Pencil className="w-3 h-3 text-amber-500 flex-shrink-0" />;
  if (status === 'deleted') return <FileMinus className="w-3 h-3 text-red-500 flex-shrink-0" />;
  if (status === 'upstream-only') return <ArrowUpCircle className="w-3 h-3 text-blue-500 flex-shrink-0" />;
  return <CircleHelp className="w-3 h-3 text-neutral-400 flex-shrink-0" />;
}

/**
 * project-detail「Workflow」tab: core-runtime drift (A1) + custom-workflow
 * drift vs marketplace upstream (A2). Polls every 60s; force button bypasses
 * the server TTL cache.
 */
export function WorkflowVersionPanel({ projectId }: { projectId: string }) {
  const qc = useQueryClient();
  const { data, isLoading, error, isFetching } = useQuery({
    queryKey: ['workflow-version', projectId],
    queryFn: () => api.getWorkflowVersion(projectId),
    refetchInterval: 60_000,
  });

  const force = () =>
    api.getWorkflowVersion(projectId, true).then(() =>
      qc.invalidateQueries({ queryKey: ['workflow-version', projectId] }),
    );

  if (isLoading) return <div className="text-neutral-400 text-sm">检测中...</div>;
  if (error) return <div className="text-red-500 text-sm">错误：{error.message}</div>;
  if (!data) return null;
  const s = data.status;

  return (
    <div className="space-y-4" data-testid="workflow-version-panel">
      <div className="flex items-center gap-2 flex-wrap">
        <span className={cn('inline-block px-2 py-0.5 rounded text-xs font-medium', OVERALL[s.overall].cls)}>
          {OVERALL[s.overall].label}
        </span>
        <button onClick={force} disabled={isFetching}
          className="flex items-center gap-1 px-2 py-0.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40">
          <RefreshCw className={cn('w-3 h-3', isFetching && 'animate-spin')} /> 强制刷新
        </button>
        {s.lastSyncAt && (
          <span className="text-xs text-neutral-400">上次同步 {formatRelativeTime(s.lastSyncAt)}</span>
        )}
      </div>

      <section className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium">核心运行时</h3>
          <div className="text-xs text-neutral-400">
            <span className="font-mono">{s.core.localVersion ?? '?'}</span>
            {s.core.latestVersion && (
              <> / 最新 <span className={cn('font-mono', VERSION_CLS[s.core.versionStatus])}>{s.core.latestVersion}</span></>
            )}
            {s.core.versionStatus === 'behind' && <span className="ml-1 text-blue-500">落后</span>}
            {s.core.versionStatus === 'unknown' && <span className="ml-1">（npm 不可达）</span>}
          </div>
        </div>
        {s.core.driftFiles.length === 0 ? (
          <div className="flex items-center gap-1 text-xs text-neutral-400">
            <CheckCircle2 className="w-3.5 h-3.5 text-green-500" /> 无本地修改
          </div>
        ) : (
          <DriftList files={s.core.driftFiles} />
        )}
      </section>

      <section className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium">定制 Workflow</h3>
          <div className="text-xs text-neutral-400">
            <span className="font-mono">{s.workflow.id}</span>
            <span className="ml-2">{s.workflow.source}</span>
            {s.workflow.sourceProvider && (
              <span className="ml-2">
                {s.workflow.sourceProvider}
                {s.workflow.sourceHost ? ` · ${s.workflow.sourceHost}` : ''}
              </span>
            )}
            {!s.workflow.upstreamReachable && s.workflow.id !== 'native' && (
              <span className="ml-2 text-amber-500">上游不可达</span>
            )}
          </div>
        </div>
        {s.workflow.id === 'native' ? (
          <div className="text-xs text-neutral-400">使用原生 native workflow（由核心运行时跟踪）</div>
        ) : s.workflow.driftFiles.length === 0 ? (
          <div className="flex items-center gap-1 text-xs text-neutral-400">
            <CheckCircle2 className="w-3.5 h-3.5 text-green-500" /> 与 marketplace 上游一致
          </div>
        ) : (
          <DriftList files={s.workflow.driftFiles} />
        )}
      </section>
    </div>
  );
}

function DriftList({ files }: { files: FileDrift[] }) {
  return (
    <ul className="space-y-1">
      {files.map((f) => (
        <li key={f.path} className="flex items-center gap-2 text-xs">
          <StatusIcon status={f.status} />
          <code className="flex-1 truncate text-neutral-600 dark:text-neutral-400">{f.path}</code>
          <span className="text-neutral-400">{f.status}</span>
        </li>
      ))}
    </ul>
  );
}
