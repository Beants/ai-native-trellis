import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, AlertCircle, Info, CheckCircle2 } from 'lucide-react';
import { api } from '@/lib/api';
import type { AttentionItem, AttentionSeverity } from '@/types/api';

const cn = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

const severityConfig: Record<AttentionSeverity, { icon: typeof AlertTriangle; color: string; bg: string }> = {
  critical: { icon: AlertCircle, color: 'text-red-600 dark:text-red-400', bg: 'bg-red-50 dark:bg-red-950/30' },
  warning: { icon: AlertTriangle, color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-950/30' },
  info: { icon: Info, color: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-950/30' },
};

const kindLabels: Record<string, string> = {
  'stale-task': '超时任务',
  'gate-failure': '门禁失败',
  'soft-scar': '软门禁痕迹',
  'baseline-regression': '基线回归',
  'dirty-worktree': '脏工作树',
  'missing-plan': '缺少规划',
};

export function AttentionInbox() {
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({
    queryKey: ['attention-overview'],
    queryFn: () => api.getAttention(),
    refetchInterval: 30000,
  });

  if (isLoading) return null;

  const items = data?.items ?? [];
  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-950/20 p-4 mb-6">
        <div className="flex items-center gap-2 text-green-700 dark:text-green-300">
          <CheckCircle2 className="w-4 h-4" />
          <span className="text-sm font-medium">全部就绪</span>
        </div>
        <p className="text-xs text-green-600 dark:text-green-400 mt-1">无待处理事项。</p>
      </div>
    );
  }

  return (
    <div className="mb-6">
      <h2 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-3 flex items-center gap-2">
        <AlertCircle className="w-4 h-4" />
        注意力收件箱 ({items.length})
      </h2>
      <div className="space-y-2">
        {items.map((item, i) => {
          const cfg = severityConfig[item.severity];
          const Icon = cfg.icon;
          return (
            <button
              key={`${item.kind}-${item.projectId}-${item.taskId ?? i}`}
              onClick={() => item.taskId
                ? navigate(`/projects/${item.projectId}/tasks/${item.taskId}`)
                : navigate(`/projects/${item.projectId}`)}
              className={cn(
                'w-full text-left rounded-lg border border-neutral-200 dark:border-neutral-800 p-3 hover:border-neutral-300 dark:hover:border-neutral-700 transition-colors flex items-start gap-3',
                cfg.bg,
              )}
            >
              <Icon className={cn('w-4 h-4 mt-0.5 shrink-0', cfg.color)} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className={cn('text-xs font-medium', cfg.color)}>
                    {kindLabels[item.kind] ?? item.kind}
                  </span>
                  <span className="text-xs text-neutral-400">·</span>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">{item.projectId}</span>
                </div>
                <p className="text-sm text-neutral-700 dark:text-neutral-300 mt-0.5 truncate">{item.title}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
