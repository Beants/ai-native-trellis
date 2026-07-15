import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, ListTodo } from 'lucide-react';
import { api } from '@/lib/api';
import { useFiltersStore } from '@/stores';
import { formatRelativeTime, statusColor, priorityColor } from '@/lib/format';
import type { RichTask, OverviewData } from '@/types/api';

const cn = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

export default function AllTasks() {
  const filters = useFiltersStore();
  const overview = useQuery<OverviewData>({ queryKey: ['overview'], queryFn: api.getOverview });

  const allProjectsQueries = useQuery({
    queryKey: ['all-tasks', overview.data?.projects.map((p) => p.id).join(',')],
    queryFn: async () => {
      const projects = overview.data!.projects;
      const results = await Promise.all(projects.map((p) => api.getProject(p.id)));
      return results.flatMap((proj) => proj.tasks);
    },
    enabled: !!overview.data && overview.data.projects.length > 0,
  });

  const tasks = useMemo(() => {
    const all = allProjectsQueries.data ?? [];
    return all
      .filter((t) => filters.status === 'all' || t.status === filters.status)
      .filter((t) => filters.priority === 'all' || t.priority === filters.priority)
      .filter((t) => filters.projectId === 'all' || t.projectId === filters.projectId)
      .filter((t) => filters.assignee === 'all' || t.assignee === filters.assignee)
      .filter((t) =>
        filters.search === '' ||
        t.title.toLowerCase().includes(filters.search.toLowerCase()) ||
        t.description.toLowerCase().includes(filters.search.toLowerCase()),
      );
  }, [allProjectsQueries.data, filters]);

  const assignees = useMemo(() => {
    const all = allProjectsQueries.data ?? [];
    return Array.from(new Set(all.map((t) => t.assignee))).sort();
  }, [allProjectsQueries.data]);

  if (overview.isLoading) return <div className="text-neutral-400">加载中...</div>;

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">任务</h1>
        <span className="text-xs text-neutral-400">{tasks.length} 条</span>
      </header>

      <div className="flex flex-wrap gap-2 items-center">
        <Select value={filters.status} onChange={(v) => filters.setStatus(v as typeof filters.status)} testId="filter-status"
          options={[{ v: 'all', l: '全部状态' }, { v: 'planning', l: '规划中' }, { v: 'in_progress', l: '进行中' }, { v: 'completed', l: '已完成' }]} />
        <Select value={filters.priority} onChange={(v) => filters.setPriority(v as typeof filters.priority)}
          options={[{ v: 'all', l: '全部优先级' }, { v: 'P0', l: 'P0' }, { v: 'P1', l: 'P1' }, { v: 'P2', l: 'P2' }, { v: 'P3', l: 'P3' }]} />
        <Select value={filters.projectId} onChange={(v) => filters.setProject(v)}
          options={[{ v: 'all', l: '全部项目' }, ...overview.data?.projects.map((p) => ({ v: p.id, l: p.name })) ?? []]} />
        <Select value={filters.assignee} onChange={(v) => filters.setAssignee(v)}
          options={[{ v: 'all', l: '全部负责人' }, ...assignees.map((a) => ({ v: a, l: a }))]} />
        <div className="relative flex-1 min-w-[12rem]">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-400" />
          <input type="search" placeholder="搜索..." value={filters.search} onChange={(e) => filters.setSearch(e.target.value)}
            className="w-full pl-7 pr-2 py-1.5 text-sm rounded-lg border border-neutral-200 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 outline-none focus:border-neutral-400"
            data-testid="filter-search" />
        </div>
      </div>

      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-400">
              <th className="text-left font-normal px-4 py-2">项目</th>
              <th className="text-left font-normal px-4 py-2">标题</th>
              <th className="text-left font-normal px-4 py-2 w-20">状态</th>
              <th className="text-left font-normal px-4 py-2 w-16">优先级</th>
              <th className="text-left font-normal px-4 py-2 w-28">负责人</th>
              <th className="text-left font-normal px-4 py-2 w-24">活动</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((t) => (
              <tr key={`${t.projectId}-${t.id}`} className="border-b border-neutral-100 dark:border-neutral-800/50 last:border-0 hover:bg-neutral-50 dark:hover:bg-neutral-800/30">
                <td className="px-4 py-2 text-xs text-neutral-400">{t.projectId}</td>
                <td className="px-4 py-2">
                  <Link to={`/tasks/${t.projectId}/${t.id}`} className="text-neutral-900 dark:text-neutral-100 hover:text-blue-500">
                    {t.title}
                  </Link>
                  {t.isArchived && <span className="ml-2 text-xs text-neutral-400">归档</span>}
                </td>
                <td className="px-4 py-2">
                  <span className={cn('inline-block px-1.5 py-0.5 rounded text-xs', statusColor(t.status))}>{t.status}</span>
                </td>
                <td className="px-4 py-2">
                  <span className={cn('inline-block px-1.5 py-0.5 rounded text-xs font-mono', priorityColor(t.priority))}>{t.priority}</span>
                </td>
                <td className="px-4 py-2 text-xs text-neutral-500">{t.assignee}</td>
                <td className="px-4 py-2 text-xs text-neutral-400">{formatRelativeTime(t.lastActivityAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {tasks.length === 0 ? (
          <div className="px-4 py-16 text-center">
            <ListTodo className="w-8 h-8 text-neutral-300 dark:text-neutral-700 mx-auto mb-3" />
            <div className="text-sm text-neutral-400">无匹配任务</div>
            <div className="text-xs text-neutral-300 mt-1">试试调整筛选条件</div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Select({ value, onChange, options, testId }: { value: string; onChange: (v: string) => void; options: Array<{ v: string; l: string }>; testId?: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} data-testid={testId}
      className="rounded-lg border border-neutral-200 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 px-2 py-1.5 text-sm outline-none focus:border-neutral-400">
      {options.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
    </select>
  );
}
