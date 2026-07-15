import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, MinusCircle, ChevronDown, ChevronRight } from 'lucide-react';
import { api } from '@/lib/api';
import type { GateResultEvent } from '@/types/api';

const cn = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

const statusConfig: Record<string, { icon: typeof CheckCircle2; color: string }> = {
  pass: { icon: CheckCircle2, color: 'text-green-600 dark:text-green-400' },
  fail: { icon: XCircle, color: 'text-red-600 dark:text-red-400' },
  warn: { icon: AlertTriangle, color: 'text-amber-600 dark:text-amber-400' },
  skipped: { icon: MinusCircle, color: 'text-neutral-400' },
};

interface EvidencePanelProps {
  projectId: string;
  taskId: string;
}

export function EvidencePanel({ projectId, taskId }: EvidencePanelProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['task-evidence', projectId, taskId],
    queryFn: () => api.getTaskEvidence(projectId, taskId),
    enabled: !!projectId && !!taskId,
  });

  const { data: readinessData } = useQuery({
    queryKey: ['task-readiness', projectId, taskId],
    queryFn: () => api.getTaskReadiness(projectId, taskId),
    enabled: !!projectId && !!taskId,
  });

  if (isLoading) return <div className="text-neutral-400 text-sm py-4">加载证据...</div>;
  if (error) return <div className="text-red-500 text-sm py-4">加载失败：{error.message}</div>;

  const summary = data?.evidenceSummary;
  const baselineDiff = data?.baselineDiff;
  const readiness = readinessData?.readiness;

  const hasReadiness = readiness && (readiness.prdReady || readiness.sourceIndexReady || readiness.selfCheckPassed);
  if (!summary && !baselineDiff && !hasReadiness) {
    return (
      <div className="text-center py-8">
        <MinusCircle className="w-8 h-8 mx-auto text-neutral-300 dark:text-neutral-700 mb-2" />
        <p className="text-sm text-neutral-400">该任务暂无证据文件</p>
        <p className="text-xs text-neutral-400 mt-1">运行 baseline.py / gate_result.py 后会出现</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {readiness && <ReadinessSection readiness={readiness} />}
      {summary && <EvidenceSummarySection summary={summary} />}
      {baselineDiff && <BaselineDiffSection diff={baselineDiff} />}
    </div>
  );
}

function ReadinessSection({ readiness }: { readiness: NonNullable<ReturnType<typeof Object>['readiness']> & object }) {
  const r = readiness as any;
  const badgeState = !r.prdReady ? 'not_started' : !r.selfCheckPassed ? 'planning' : !r.specFreezeConfirmed ? 'ready' : 'frozen';
  const badgeLabels: Record<string, string> = { not_started: '未开始', planning: '规划中', ready: '就绪', frozen: '已冻结' };
  const badgeColors: Record<string, string> = {
    not_started: 'bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400',
    planning: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
    ready: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
    frozen: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
  };

  const flags: Array<{ label: string; ok: boolean }> = [
    { label: 'PRD', ok: r.prdReady },
    { label: 'Design', ok: r.designReady },
    { label: 'Implement', ok: r.implementReady },
    { label: 'Source Index', ok: r.sourceIndexReady },
    { label: 'Self-Check', ok: r.selfCheckPassed },
    { label: 'Spec Freeze', ok: r.specFreezeConfirmed },
  ];

  return (
    <div>
      <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-2">规划就绪度</h3>
      <div className="flex items-center gap-2 mb-3">
        <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', badgeColors[badgeState])}>
          {badgeLabels[badgeState]}
        </span>
        {r.status && <span className="text-xs text-neutral-400">status: {r.status}</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        {flags.map((f) => (
          <span key={f.label} className={cn('text-xs px-2 py-1 rounded', f.ok ? 'bg-green-50 text-green-600 dark:bg-green-950/30 dark:text-green-400' : 'bg-neutral-100 text-neutral-400 dark:bg-neutral-800')}>
            {f.ok ? '✓' : '✗'} {f.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function EvidenceSummarySection({ summary }: { summary: NonNullable<NonNullable<ReturnType<typeof api.getTaskEvidence> extends Promise<infer T> ? T extends { evidenceSummary: infer S } ? S : never : never>> }) {
  const s = summary as any;
  return (
    <div>
      <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-2">证据摘要</h3>
      <div className="flex flex-wrap gap-3 mb-3">
        <Stat label="总计" value={s.total} />
        <Stat label="通过" value={s.pass} color="text-green-600 dark:text-green-400" />
        <Stat label="失败" value={s.fail} color="text-red-600 dark:text-red-400" />
        <Stat label="警告" value={s.warn} color="text-amber-600 dark:text-amber-400" />
        <Stat label="跳过" value={s.skipped} />
        {s.hardFailures > 0 && <Stat label="硬门禁失败" value={s.hardFailures} color="text-red-600 dark:text-red-400" />}
        {s.softScars > 0 && <Stat label="软门禁痕迹" value={s.softScars} color="text-amber-600 dark:text-amber-400" />}
      </div>
      {s.recentEvents && s.recentEvents.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs text-neutral-400">最近事件</p>
          {s.recentEvents.map((ev: GateResultEvent, i: number) => {
            const cfg = statusConfig[ev.status] ?? statusConfig.skipped!;
            const Icon = cfg.icon;
            return (
              <div key={i} className="flex items-center gap-2 text-xs py-1">
                <Icon className={cn('w-3 h-3 shrink-0', cfg.color)} />
                <span className="text-neutral-400 w-16 shrink-0">[{ev.phase}]</span>
                <span className="text-neutral-500 dark:text-neutral-400 w-20 shrink-0 truncate">{ev.gate}</span>
                <span className="text-neutral-600 dark:text-neutral-300 flex-1 truncate">{ev.summary}</span>
                <span className="text-neutral-300 dark:text-neutral-600 shrink-0">{ev.ts.slice(11, 19)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function BaselineDiffSection({ diff }: { diff: any }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div>
      <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-2">基线对比</h3>
      {diff.blocking ? (
        <div className="rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 p-3 mb-2">
          <div className="flex items-center gap-2 text-red-700 dark:text-red-300">
            <XCircle className="w-4 h-4" />
            <span className="text-sm font-medium">阻断：{diff.newFailures.length} 个新增失败</span>
          </div>
        </div>
      ) : (
        <div className="rounded-lg bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800 p-3 mb-2">
          <div className="flex items-center gap-2 text-green-700 dark:text-green-300">
            <CheckCircle2 className="w-4 h-4" />
            <span className="text-sm font-medium">无新增失败</span>
          </div>
        </div>
      )}
      <div className="flex gap-3 text-xs">
        <span className="text-red-600 dark:text-red-400">新增: {diff.newFailures.length}</span>
        <span className="text-amber-600 dark:text-amber-400">已知: {diff.knownFailures.length}</span>
        <span className="text-green-600 dark:text-green-400">已解决: {diff.resolvedFailures.length}</span>
      </div>
      {(diff.newFailures.length > 0 || diff.knownFailures.length > 0) && (
        <button
          onClick={() => setExpanded(!expanded)}
          className="text-xs text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 mt-2 flex items-center gap-1"
        >
          {expanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          {expanded ? '收起详情' : '展开详情'}
        </button>
      )}
      {expanded && (
        <div className="mt-2 space-y-1">
          {diff.newFailures.map((f: string, i: number) => (
            <div key={`new-${i}`} className="text-xs text-red-600 dark:text-red-400 font-mono pl-4">+ {f}</div>
          ))}
          {diff.knownFailures.map((f: string, i: number) => (
            <div key={`known-${i}`} className="text-xs text-amber-600 dark:text-amber-400 font-mono pl-4">~ {f}</div>
          ))}
          {diff.resolvedFailures.map((f: string, i: number) => (
            <div key={`resolved-${i}`} className="text-xs text-green-600 dark:text-green-400 font-mono pl-4">- {f}</div>
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <div className="text-center">
      <div className={cn('text-lg font-semibold', color ?? 'text-neutral-700 dark:text-neutral-300')}>{value}</div>
      <div className="text-xs text-neutral-400">{label}</div>
    </div>
  );
}
