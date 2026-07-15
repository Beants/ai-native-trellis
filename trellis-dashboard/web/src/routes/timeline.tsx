import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { List, BarChart3, ChevronLeft, ChevronRight, Calendar, CheckCircle2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useTimelineStore } from '@/stores';
import { formatDate, statusColor } from '@/lib/format';
import { GanttChart } from '@/components/GanttChart';
import { HealthTrendChart } from '@/components/HealthTrendChart';
import type { RichTask, OverviewData } from '@/types/api';
import type { TimeGranularity } from '@/stores';

const cn = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');
const PAGE_SIZE = 50;

function computeCutoff(range: string): Date | null {
  if (range === 'all' || range === 'custom') return null;
  const days = range === '7d' ? 7 : range === '30d' ? 30 : range === '90d' ? 90 : range === '365d' ? 365 : 0;
  return days ? new Date(Date.now() - days * 86_400_000) : null;
}

export default function Timeline() {
  const { timeRange, setTimeRange, viewMode, setViewMode, customStart, customEnd, setCustomRange } = useTimelineStore();
  const [page, setPage] = useState(0);
  const [trendGranularity, setTrendGranularity] = useState<TimeGranularity>('month');
  const overview = useQuery<OverviewData>({ queryKey: ['overview'], queryFn: api.getOverview });

  const allTasksQuery = useQuery({
    queryKey: ['timeline-tasks', overview.data?.projects.map((p) => p.id).join(',')],
    queryFn: async () => {
      const results = await Promise.all(overview.data!.projects.map((p) => api.getProject(p.id)));
      return results.flatMap((proj) => proj.tasks);
    },
    enabled: !!overview.data && overview.data.projects.length > 0,
  });

  const filtered = useMemo(() => {
    const all = allTasksQuery.data ?? [];
    const cutoff = computeCutoff(timeRange);
    return all
      .filter((t) => {
        if (timeRange === 'custom') {
          const st = useTimelineStore.getState().customStart;
          const en = useTimelineStore.getState().customEnd;
          if (st && new Date(t.createdAt) < new Date(st)) return false;
          if (en && new Date(t.createdAt) > new Date(en)) return false;
          return true;
        }
        return !cutoff || new Date(t.createdAt) >= cutoff;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [allTasksQuery.data, timeRange]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageTasks = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
  const heatData = useMemo(() => buildHeat(filtered), [filtered]);

  if (overview.isLoading || allTasksQuery.isLoading) return <div className="text-neutral-400">加载中...</div>;

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">时间线</h1>
        <span className="text-xs text-neutral-400">{filtered.length} 条</span>
      </header>

      <div className="flex items-center gap-2 flex-wrap">
        {(['7d', '30d', '90d', '365d', 'all', 'custom'] as const).map((r) => (
          <button key={r} onClick={() => { setTimeRange(r); setPage(0); }}
            className={cn('px-2.5 py-1 rounded-lg text-xs', timeRange === r ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800')}
            data-testid={`range-${r}`}>
            {r === 'all' ? '全部' : r === 'custom' ? '自定义' : r.replace('d', '天')}
          </button>
        ))}
        {timeRange === 'custom' && (
          <span className="flex items-center gap-1">
            <input type="date" value={customStart} onChange={(e) => setCustomRange(e.target.value, customEnd)}
              className="rounded-lg border border-neutral-200 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 px-1.5 py-0.5 text-xs" data-testid="custom-start" />
            <span className="text-neutral-400">→</span>
            <input type="date" value={customEnd} onChange={(e) => setCustomRange(customStart, e.target.value)}
              className="rounded-lg border border-neutral-200 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 px-1.5 py-0.5 text-xs" data-testid="custom-end" />
          </span>
        )}
        <div className="ml-auto flex gap-1">
          <button onClick={() => setViewMode('list')} className={cn('flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs', viewMode === 'list' ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800')} data-testid="view-list">
            <List className="w-3.5 h-3.5" /> 列表
          </button>
          <button onClick={() => setViewMode('gantt')} className={cn('flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs', viewMode === 'gantt' ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800')} data-testid="view-gantt">
            <BarChart3 className="w-3.5 h-3.5" /> 甘特
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="text-neutral-400 text-sm">暂无记录</div>
      ) : viewMode === 'gantt' ? (
        <GanttChart tasks={filtered} startDate={timeRange === 'custom' && customStart ? customStart : undefined} endDate={timeRange === 'custom' && customEnd ? customEnd : undefined} />
      ) : (
        <>
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-400">
                  <th className="text-left font-normal px-4 py-2">项目</th>
                  <th className="text-left font-normal px-4 py-2">标题</th>
                  <th className="text-left font-normal px-4 py-2 w-20">状态</th>
                  <th className="text-left font-normal px-4 py-2 w-24">创建</th>
                  <th className="text-left font-normal px-4 py-2 w-24">完成</th>
                  <th className="text-left font-normal px-4 py-2 w-12">天</th>
                </tr>
              </thead>
              <tbody>
                {pageTasks.map((t) => {
                  const created = new Date(t.createdAt);
                  const completed = t.completedAt ? new Date(t.completedAt) : null;
                  const days = completed ? Math.round((completed.getTime() - created.getTime()) / 86_400_000) : null;
                  return (
                    <tr key={`${t.projectId}-${t.id}`} className="border-b border-neutral-100 dark:border-neutral-800/50 last:border-0 hover:bg-neutral-50 dark:hover:bg-neutral-800/30">
                      <td className="px-4 py-2 text-xs text-neutral-400">{t.projectId}</td>
                      <td className="px-4 py-2">
                        <Link to={`/tasks/${t.projectId}/${t.id}`} className="hover:text-blue-500">{t.title}</Link>
                        {t.isArchived && <span className="ml-2 text-xs text-neutral-400">归档</span>}
                      </td>
                      <td className="px-4 py-2"><span className={cn('inline-block px-1.5 py-0.5 rounded text-xs', statusColor(t.status))}>{t.status}</span></td>
                      <td className="px-4 py-2 text-xs text-neutral-400">{formatDate(t.createdAt)}</td>
                      <td className="px-4 py-2 text-xs text-neutral-400">{t.completedAt ? formatDate(t.completedAt) : '—'}</td>
                      <td className="px-4 py-2 text-xs text-neutral-400">{days ?? '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setPage(Math.max(0, safePage - 1))} disabled={safePage === 0}
              className="p-1 rounded-lg text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-20">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs text-neutral-400">第 {safePage + 1} / {totalPages} 页</span>
            <button onClick={() => setPage(Math.min(totalPages - 1, safePage + 1))} disabled={safePage >= totalPages - 1}
              className="p-1 rounded-lg text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-20">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </>
      )}

      {/* 趋势 + 热力图（从 Overview 移入） */}
      {filtered.length > 0 && (
        <div className="space-y-3 pt-4">
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-4">
            <div className="flex items-center gap-2 mb-3">
              <Calendar className="w-4 h-4 text-neutral-400" />
              <span className="text-sm font-medium">趋势</span>
              <div className="ml-auto flex gap-1">
                {(['week', 'month', 'quarter', 'year'] as const).map((g) => (
                  <button key={g} onClick={() => setTrendGranularity(g)}
                    className={cn('px-2 py-0.5 rounded text-xs', trendGranularity === g ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'text-neutral-400 hover:text-neutral-600')}>
                    {{ week: '周', month: '月', quarter: '季', year: '年' }[g]}
                  </button>
                ))}
              </div>
            </div>
            <HealthTrendChart tasks={filtered} granularity={trendGranularity} />
          </div>

          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-4">
            <div className="flex items-center gap-2 mb-3">
              <CheckCircle2 className="w-4 h-4 text-green-500" />
              <span className="text-sm font-medium">每日完成量（近 90 天）</span>
            </div>
            <HeatMap data={heatData} />
          </div>
        </div>
      )}
    </div>
  );
}

function HeatMap({ data }: { data: Array<{ date: string; count: number }> }) {
  const maxCount = Math.max(...data.map((d) => d.count), 1);
  return (
    <div className="flex flex-wrap gap-0.5">
      {data.map((d, i) => {
        const intensity = d.count / maxCount;
        return (
          <div key={i}
            className={cn('w-2.5 h-2.5 rounded-sm',
              d.count === 0 ? 'bg-neutral-100 dark:bg-neutral-800' :
              intensity > 0.66 ? 'bg-green-600' : intensity > 0.33 ? 'bg-green-400' : 'bg-green-200')}
            title={`${d.date}: ${d.count}`} />
        );
      })}
    </div>
  );
}

function buildHeat(tasks: Array<RichTask>): Array<{ date: string; count: number }> {
  const days: Map<string, number> = new Map();
  const today = new Date();
  for (let i = 89; i >= 0; i--) days.set(new Date(today.getTime() - i * 86_400_000).toISOString().slice(0, 10), 0);
  for (const t of tasks) if (t.completedAt) {
    const k = new Date(t.completedAt).toISOString().slice(0, 10);
    if (days.has(k)) days.set(k, (days.get(k) ?? 0) + 1);
  }
  return Array.from(days.entries()).map(([date, count]) => ({ date, count }));
}
