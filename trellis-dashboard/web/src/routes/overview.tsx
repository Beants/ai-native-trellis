import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useState, useMemo } from 'react';
import { ChevronDown, ChevronLeft, Clock, Activity, ArrowUp, AlertTriangle, GitBranch, Calendar, ListTodo, BookOpen } from 'lucide-react';
import { useOverview } from '@/hooks';
import { api } from '@/lib/api';
import { formatRelativeTime } from '@/lib/format';
import { HealthBadge } from '@/components/HealthBadge';
import { HealthTrendChart } from '@/components/HealthTrendChart';
import { AttentionInbox } from '@/components/AttentionInbox';
import type { TimeGranularity } from '@/stores';
import type { RichTask, Worktree } from '@/types/api';

const DAY = 86400000;
const cn = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

const healthOrder: Record<string, number> = { red: 0, yellow: 1, green: 2 };

export default function Overview() {
  const { data, isLoading, error } = useOverview();
  const [granularity, setGranularity] = useState<TimeGranularity>('month');
  const [showTrend, setShowTrend] = useState(false);

  const allProjectsQuery = useQuery({
    queryKey: ['overview-full', data?.projects.map((p) => p.id).join(',')],
    queryFn: async () => data ? Promise.all(data.projects.map((p) => api.getProject(p.id))) : [],
    enabled: !!data && data.projects.length > 0,
  });

  const allTasks = useMemo(() =>
    (allProjectsQuery.data ?? []).flatMap((proj) => proj.tasks.map((t) => ({ ...t, projectId: proj.id }))),
    [allProjectsQuery.data],
  );

  const stalePlanning = useMemo(() => filterStale(allTasks, 'planning'), [allTasks]);
  const staleInProgress = useMemo(() => filterStale(allTasks, 'in_progress'), [allTasks]);
  const unpushedWT = useMemo(() => filterWT(allProjectsQuery.data ?? [], 'ahead'), [allProjectsQuery.data]);
  const dirtyWT = useMemo(() => filterWT(allProjectsQuery.data ?? [], 'dirty'), [allProjectsQuery.data]);
  const reminderTotal = stalePlanning.length + staleInProgress.length + unpushedWT.length + dirtyWT.length;

  const sortedProjects = useMemo(() => {
    return [...(data?.projects ?? [])].sort((a, b) => (healthOrder[a.health.level] ?? 9) - (healthOrder[b.health.level] ?? 9));
  }, [data]);

  if (isLoading || allProjectsQuery.isLoading) return <div className="text-neutral-400">加载中...</div>;
  if (error) return <div className="text-red-500">错误：{error.message}</div>;
  if (!data || data.projects.length === 0)
    return <div className="flex flex-col items-center justify-center py-20 space-y-3">
      <div className="text-neutral-400 text-sm">还没有注册任何项目</div>
      <Link to="/settings" className="px-4 py-2 rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 text-sm">添加项目</Link>
    </div>;

  return (
    <div className="space-y-6">
      {/* L0: Attention Inbox — evidence-driven action list */}
      <AttentionInbox />

      {/* L1: 待办提醒 — 条件渲染，空则不显示 */}
      {reminderTotal > 0 && (
        <ReminderSection
          stalePlanning={stalePlanning} staleInProgress={staleInProgress}
          unpushedWT={unpushedWT} dirtyWT={dirtyWT} total={reminderTotal}
        />
      )}

      {/* L1/L2: 项目卡片 — 按健康度排序（红→黄→绿） */}
      <div className="space-y-3">
        {sortedProjects.map((p) => {
          const projData = allProjectsQuery.data?.find((pd) => pd.id === p.id);
          const activeTasks = projData?.tasks
            .filter((t) => !t.isArchived && (t.status === 'in_progress' || t.status === 'planning'))
            .sort((a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime())
            .slice(0, 2) ?? [];
          return (
            <Link key={p.id} to={`/projects/${p.id}`} data-testid={`project-card-${p.id}`}
              className="block rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 hover:border-neutral-300 dark:hover:border-neutral-700 transition group">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="font-medium text-sm">{p.name}</div>
                  <HealthBadge health={p.health} />
                  <ProjectWorkflowBadge projectId={p.id} />
                </div>
                <span className="text-xs text-neutral-400 group-hover:text-neutral-600 dark:group-hover:text-neutral-300">
                  {formatRelativeTime(p.lastActivityAt)}
                </span>
              </div>
              {p.scanError && <div className="mt-1 text-xs text-red-500">{p.scanError}</div>}
              <div className="mt-2 flex gap-4 text-xs text-neutral-400">
                <span><span className="text-neutral-600 dark:text-neutral-300 font-medium">{p.taskCounts.planning}</span> 规划</span>
                <span><span className="text-neutral-600 dark:text-neutral-300 font-medium">{p.taskCounts.in_progress}</span> 进行</span>
                <span><span className="text-neutral-600 dark:text-neutral-300 font-medium">{p.taskCounts.completed}</span> 完成</span>
                <span className="flex items-center gap-0.5"><GitBranch className="w-3 h-3" /> {p.worktreeCount}</span>
              </div>
              {activeTasks.length > 0 && (
                <div className="mt-3 pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-1">
                  {activeTasks.map((t) => (
                    <Link key={t.id} to={`/tasks/${p.id}/${t.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-2 text-xs hover:text-blue-500 transition">
                      {t.status === 'in_progress'
                        ? <Activity className="w-3 h-3 text-blue-500 flex-shrink-0" />
                        : <Clock className="w-3 h-3 text-amber-500 flex-shrink-0" />}
                      <span className="flex-1 truncate text-neutral-600 dark:text-neutral-400">{t.title}</span>
                      <span className="text-neutral-400">{formatRelativeTime(t.lastActivityAt)}</span>
                    </Link>
                  ))}
                </div>
              )}
            </Link>
          );
        })}
      </div>

      {/* L2: 趋势图 — 折叠式 */}
      {allTasks.length > 0 && (
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800">
          <button onClick={() => setShowTrend(s => !s)} className="flex items-center gap-2 w-full p-4 text-left">
            <span className="text-sm font-medium">趋势</span>
            <span className="text-xs text-neutral-400">按{granularity === 'week' ? '周' : granularity === 'month' ? '月' : granularity === 'quarter' ? '季' : '年'}聚合</span>
            <div className="ml-auto flex gap-1">
              {(['week', 'month', 'quarter', 'year'] as const).map((g) => (
                <button key={g} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setGranularity(g); }}
                  className={cn('px-2 py-0.5 rounded text-xs', granularity === g ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'text-neutral-400 hover:text-neutral-600')}>
                  {{ week: '周', month: '月', quarter: '季', year: '年' }[g]}
                </button>
              ))}
            </div>
            <ChevronDown className={cn('w-4 h-4 text-neutral-400 transition-transform', showTrend && 'rotate-180')} />
          </button>
          {showTrend && <div className="px-4 pb-4 border-t border-neutral-100 dark:border-neutral-800 pt-4">
            <HealthTrendChart tasks={allTasks} granularity={granularity} />
          </div>}
        </div>
      )}

      {/* L3: 二级页导航 */}
      <div className="flex gap-2 pt-2">
        <NavCard to="/tasks" icon={<ListTodo className="w-4 h-4" />} label="全部任务" />
        <NavCard to="/timeline" icon={<Calendar className="w-4 h-4" />} label="时间线" />
        <NavCard to="/journal" icon={<BookOpen className="w-4 h-4" />} label="日志" />
      </div>
    </div>
  );
}

// ===== Components =====

function ReminderSection({ stalePlanning, staleInProgress, unpushedWT, dirtyWT, total }: {
  stalePlanning: Array<RichTask & { projectId: string }>;
  staleInProgress: Array<RichTask & { projectId: string }>;
  unpushedWT: Array<{ worktree: Worktree; projectName: string }>;
  dirtyWT: Array<{ worktree: Worktree; projectName: string }>;
  total: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const summary = [
    stalePlanning.length > 0 && { label: '规划', count: stalePlanning.length, color: 'text-amber-500' },
    staleInProgress.length > 0 && { label: '进行', count: staleInProgress.length, color: 'text-blue-500' },
    unpushedWT.length > 0 && { label: '推送', count: unpushedWT.length, color: 'text-red-500' },
    dirtyWT.length > 0 && { label: '提交', count: dirtyWT.length, color: 'text-orange-500' },
  ].filter(Boolean) as Array<{ label: string; count: number; color: string }>;

  const allReminders = [
    ...stalePlanning.map(t => ({ ...t, type: 'planning' as const })),
    ...staleInProgress.map(t => ({ ...t, type: 'in_progress' as const })),
  ].slice(0, 5);

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-4" data-testid="reminders">
      <button onClick={() => setExpanded(e => !e)} className="flex items-center gap-3 w-full text-left">
        <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 text-xs font-bold">{total}</span>
        <span className="text-sm font-medium">待办提醒</span>
        <div className="ml-auto flex gap-3">
          {summary.map((s, i) => (
            <span key={i} className={cn('text-xs font-mono', s.color)}>{s.count} {s.label}</span>
          ))}
        </div>
        <ChevronDown className={cn('w-4 h-4 text-neutral-400 transition-transform', expanded && 'rotate-180')} />
      </button>
      {expanded && (
        <div className="mt-3 pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-1">
          {allReminders.length > 0 && allReminders.map((t) => (
            <Link key={`${t.projectId}-${t.id}`} to={`/tasks/${t.projectId}/${t.id}`}
              className="flex items-center gap-2 text-xs hover:text-blue-500 py-0.5">
              {t.type === 'in_progress' ? <Activity className="w-3 h-3 text-blue-500 flex-shrink-0" /> : <Clock className="w-3 h-3 text-amber-500 flex-shrink-0" />}
              <span className="text-neutral-400 w-16 truncate">{t.projectId}</span>
              <span className="flex-1 truncate text-neutral-600 dark:text-neutral-400">{t.title.length > 40 ? t.title.slice(0, 40) + '…' : t.title}</span>
              <span className="text-neutral-400">{formatRelativeTime(t.createdAt)}</span>
            </Link>
          ))}
          {unpushedWT.slice(0, 3).map(({ worktree: wt, projectName }, i) => (
            <Link key={`up-${i}`} to={`/projects/${projectName}`} className="flex items-center gap-2 text-xs hover:text-blue-500 py-0.5">
              <ArrowUp className="w-3 h-3 text-red-500 flex-shrink-0" />
              <span className="text-neutral-400 w-16 truncate">{projectName}</span>
              <span className="flex-1 truncate text-neutral-600 dark:text-neutral-400">{wt.branch ?? wt.type}</span>
              <span className="text-red-500 font-mono">↑{wt.ahead}</span>
            </Link>
          ))}
          {dirtyWT.slice(0, 3).map(({ worktree: wt, projectName }, i) => (
            <Link key={`dt-${i}`} to={`/projects/${projectName}`} className="flex items-center gap-2 text-xs hover:text-blue-500 py-0.5">
              <AlertTriangle className="w-3 h-3 text-orange-500 flex-shrink-0" />
              <span className="text-neutral-400 w-16 truncate">{projectName}</span>
              <span className="flex-1 truncate text-neutral-600 dark:text-neutral-400">{wt.branch ?? wt.type}</span>
              <span className="text-orange-500">dirty</span>
            </Link>
          ))}
          {(stalePlanning.length + staleInProgress.length) > 5 && (
            <div className="text-xs text-neutral-400 pl-5 pt-1">+{(stalePlanning.length + staleInProgress.length) - 5} 更多</div>
          )}
        </div>
      )}
    </div>
  );
}

function NavCard({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <Link to={to} className="flex-1 flex items-center gap-2 rounded-xl border border-neutral-200 dark:border-neutral-800 p-3 hover:border-neutral-300 dark:hover:border-neutral-700 transition group">
      <span className="text-neutral-400 group-hover:text-neutral-900 dark:group-hover:text-neutral-100">{icon}</span>
      <span className="text-sm text-neutral-500 group-hover:text-neutral-900 dark:group-hover:text-neutral-100">{label}</span>
    </Link>
  );
}

const WF_BADGE: Record<string, { label: string; title: string; cls: string }> = {
  'core-modified': { label: '改', title: '核心运行时文件被本地修改', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' },
  'workflow-drifted': { label: '漂移', title: '定制 workflow 与上游不一致', cls: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400' },
  behind: { label: '旧', title: '安装版本落后于最新发布版', cls: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' },
  unknown: { label: '?', title: '无法判定（上游/npm 不可达）', cls: 'bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400' },
};

/** Compact per-project workflow status chip; hidden when up-to-date. */
function ProjectWorkflowBadge({ projectId }: { projectId: string }) {
  const { data } = useQuery({
    queryKey: ['workflow-version', projectId],
    queryFn: () => api.getWorkflowVersion(projectId),
    refetchInterval: 120_000,
    staleTime: 60_000,
  });
  const overall = data?.status.overall;
  const meta = overall ? WF_BADGE[overall] : undefined;
  if (!meta) return null;
  return (
    <span className={cn('inline-block px-1.5 py-0.5 rounded text-xs', meta.cls)} title={meta.title}>
      {meta.label}
    </span>
  );
}

// ===== Helpers =====

function filterStale(tasks: Array<RichTask & { projectId: string }>, status: string) {
  const ago = Date.now() - DAY;
  return tasks.filter((t) => !t.isArchived && t.status === status && new Date(t.createdAt).getTime() < ago)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()).slice(0, 10);
}

function filterWT(projects: Array<{ name: string; worktrees: Worktree[] }>, type: 'ahead' | 'dirty') {
  const r: Array<{ worktree: Worktree; projectName: string }> = [];
  for (const p of projects) for (const w of p.worktrees) {
    if (type === 'ahead' && w.ahead && w.ahead > 0) r.push({ worktree: w, projectName: p.name });
    if (type === 'dirty' && w.dirty) r.push({ worktree: w, projectName: p.name });
  }
  if (type === 'ahead') r.sort((a, b) => (b.worktree.ahead ?? 0) - (a.worktree.ahead ?? 0));
  return r.slice(0, 10);
}
