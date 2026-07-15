import { useParams, Link } from 'react-router-dom';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, Plus, GitBranch, GitCompare, FileText, Settings as SettingsIcon, ListTodo } from 'lucide-react';
import { useProject } from '@/hooks';
import { api } from '@/lib/api';
import { formatRelativeTime, statusColor, priorityColor } from '@/lib/format';
import type { RichTask, Worktree, SpecIndex } from '@/types/api';
import { WorkflowVersionPanel } from '@/components/WorkflowVersionPanel';

const cn = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');
type Tab = 'tasks' | 'spec' | 'config' | 'worktrees' | 'workflow';

export default function ProjectDetail() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data, isLoading, error } = useProject(projectId);
  const [tab, setTab] = useState<Tab>('tasks');

  if (isLoading) return <div className="text-neutral-400">加载中...</div>;
  if (error) return <div className="text-red-500">错误：{error.message}</div>;
  if (!data) return null;

  const tabs: Array<{ key: Tab; label: string; icon: React.ReactNode }> = [
    { key: 'tasks', label: '任务', icon: <ListTodo className="w-3.5 h-3.5" /> },
    { key: 'spec', label: '规格', icon: <FileText className="w-3.5 h-3.5" /> },
    { key: 'config', label: '配置', icon: <SettingsIcon className="w-3.5 h-3.5" /> },
    { key: 'worktrees', label: 'Worktree', icon: <GitBranch className="w-3.5 h-3.5" /> },
    { key: 'workflow', label: 'Workflow', icon: <GitCompare className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-6">
      <header>
        <Link to="/" className="flex items-center gap-1 text-xs text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 mb-2">
          <ChevronLeft className="w-3.5 h-3.5" /> 总览
        </Link>
        <h1 className="text-lg font-semibold">{data.name}</h1>
        <div className="text-xs text-neutral-400 mt-1">
          <code className="font-mono">{data.path}</code>
          {data.scanError && <span className="ml-2 text-red-500">{data.scanError}</span>}
        </div>
      </header>

      <nav className="flex items-center gap-1 border-b border-neutral-200 dark:border-neutral-800">
        {tabs.map(({ key, label, icon }) => (
          <button key={key} onClick={() => setTab(key)}
            className={cn('flex items-center gap-1.5 px-3 py-2 text-sm border-b-2 -mb-px',
              tab === key ? 'border-neutral-900 dark:border-white font-medium' : 'border-transparent text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100')}>
            {icon} {label}
          </button>
        ))}
      </nav>

      {tab === 'tasks' && <TasksTab projectId={data.id} tasks={data.tasks} />}
      {tab === 'spec' && <SpecTab projectId={data.id} indexes={data.specIndexes} />}
      {tab === 'config' && <ConfigTab config={data.configSummary} />}
      {tab === 'worktrees' && <WorktreesTab worktrees={data.worktrees} />}
      {tab === 'workflow' && <WorkflowVersionPanel projectId={data.id} />}
    </div>
  );
}

function TasksTab({ projectId, tasks }: { projectId: string; tasks: RichTask[] }) {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');

  const createTask = async () => {
    if (!title.trim()) return;
    try {
      await api.createTask(projectId, { title: title.trim() });
      setTitle(''); setShowForm(false);
      qc.invalidateQueries({ queryKey: ['project', projectId] });
      qc.invalidateQueries({ queryKey: ['overview'] });
    } catch { }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs text-neutral-400">{tasks.length} 个任务</span>
        <button onClick={() => setShowForm(!showForm)}
          className="flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800">
          <Plus className="w-3.5 h-3.5" /> {showForm ? '取消' : '新建'}
        </button>
      </div>
      {showForm && (
        <div className="flex gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && createTask()}
            placeholder="任务标题..." data-testid="new-task-title"
            className="flex-1 rounded-lg border border-neutral-200 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 px-3 py-1.5 text-sm outline-none focus:border-neutral-400" />
          <button onClick={createTask} className="px-4 py-1.5 text-sm rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-900">创建</button>
        </div>
      )}
      {tasks.length === 0 ? (
        <div className="text-neutral-400 text-sm py-8 text-center">暂无任务</div>
      ) : (
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-neutral-200 dark:border-neutral-800 text-xs text-neutral-400">
              <th className="text-left font-normal px-4 py-2">标题</th>
              <th className="text-left font-normal px-4 py-2 w-20">状态</th>
              <th className="text-left font-normal px-4 py-2 w-16">优先级</th>
              <th className="text-left font-normal px-4 py-2 w-28">负责人</th>
              <th className="text-left font-normal px-4 py-2 w-24">活动</th>
            </tr></thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t.id} className="border-b border-neutral-100 dark:border-neutral-800/50 last:border-0 hover:bg-neutral-50 dark:hover:bg-neutral-800/30">
                  <td className="px-4 py-2">
                    <Link to={`/tasks/${projectId}/${t.id}`} className="hover:text-blue-500">{t.title}</Link>
                    {t.isArchived && <span className="ml-2 text-xs text-neutral-400">归档</span>}
                  </td>
                  <td className="px-4 py-2"><span className={cn('inline-block px-1.5 py-0.5 rounded text-xs', statusColor(t.status))}>{t.status}</span></td>
                  <td className="px-4 py-2"><span className={cn('inline-block px-1.5 py-0.5 rounded text-xs font-mono', priorityColor(t.priority))}>{t.priority}</span></td>
                  <td className="px-4 py-2 text-xs text-neutral-500">{t.assignee}</td>
                  <td className="px-4 py-2 text-xs text-neutral-400">{formatRelativeTime(t.lastActivityAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function SpecTab({ projectId, indexes }: { projectId: string; indexes: SpecIndex[] }) {
  if (indexes.length === 0) return <div className="text-neutral-400 text-sm py-8 text-center">暂无规格索引</div>;
  return (
    <div className="space-y-3">
      {indexes.map((idx) => (
        <div key={idx.package} className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-4">
          <div className="font-medium text-sm">{idx.title}</div>
          <div className="text-xs text-neutral-400 mb-3">{idx.package}</div>
          {idx.entries.length > 0 ? (
            <ul className="space-y-1">
              {idx.entries.map((e, i) => {
                const parts = e.path.split('/');
                const fileName = parts[parts.length - 1] ?? '';
                const pkg = parts[parts.length - 2] ?? '';
                return (
                  <li key={i}>
                    <Link to={`/projects/${projectId}/spec/${pkg}/${fileName}`} className="text-sm hover:text-blue-500">{e.title}</Link>
                    {e.description && <span className="text-neutral-400 text-xs ml-1">— {e.description}</span>}
                  </li>
                );
              })}
            </ul>
          ) : <div className="text-xs text-neutral-400">无条目</div>}
        </div>
      ))}
    </div>
  );
}

function ConfigTab({ config }: { config: { packages: string[]; defaultPackage: string | null } }) {
  return (
    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 space-y-2 text-sm">
      <div className="flex gap-2"><span className="text-neutral-400 w-20">包</span><span>{config.packages.length > 0 ? config.packages.join(', ') : '—'}</span></div>
      <div className="flex gap-2"><span className="text-neutral-400 w-20">默认包</span><span>{config.defaultPackage ?? '—'}</span></div>
    </div>
  );
}

function WorktreesTab({ worktrees }: { worktrees: Worktree[] }) {
  if (worktrees.length === 0) return <div className="text-neutral-400 text-sm py-8 text-center">暂无 worktree</div>;
  const typeColor: Record<string, string> = {
    main: 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900',
    orca: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
    multica: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  };
  return (
    <div className="space-y-2">
      {worktrees.map((w, i) => (
        <div key={i} className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={cn('inline-block px-2 py-0.5 rounded text-xs font-mono', typeColor[w.type] ?? 'bg-neutral-100 dark:bg-neutral-800')}>{w.type}</span>
            {w.branch && <span className="text-xs text-neutral-500">{w.branch}</span>}
            {w.dirty !== undefined && (
              <span className={cn('text-xs px-1.5 py-0.5 rounded', w.dirty ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400' : 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400')}>
                {w.dirty ? '未提交' : '干净'}
              </span>
            )}
            {w.ahead !== undefined && w.ahead > 0 && <span className="text-xs text-blue-500">↑{w.ahead}</span>}
            {w.behind !== undefined && w.behind > 0 && <span className="text-xs text-red-500">↓{w.behind}</span>}
          </div>
          {w.lastCommitMessage && <div className="mt-1 text-xs text-neutral-500 truncate">{w.lastCommitMessage}</div>}
          {w.lastCommitDate && <div className="text-xs text-neutral-400">{formatRelativeTime(w.lastCommitDate)}</div>}
          <code className="block mt-1 text-xs text-neutral-400 break-all">{w.path}</code>
        </div>
      ))}
    </div>
  );
}
