import { useParams, Link } from 'react-router-dom';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, Copy, ExternalLink, GitBranch } from 'lucide-react';
import { useTask } from '@/hooks';
import { api } from '@/lib/api';
import { useToast } from '@/components/Toast';
import { MarkdownViewer } from '@/components/MarkdownViewer';
import { EvidencePanel } from '@/components/EvidencePanel';
import { statusColor, priorityColor, formatDate } from '@/lib/format';
import type { TaskStatus } from '@/types/api';

const cn = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

export default function TaskDetail() {
  const { projectId, taskId } = useParams<{ projectId: string; taskId: string }>();
  const { data, isLoading, error } = useTask(projectId, taskId);
  const qc = useQueryClient();
  const toast = useToast();
  const [activeDoc, setActiveDoc] = useState<'prd' | 'design' | 'implement' | 'evidence'>('prd');
  const [optimisticStatus, setOptimisticStatus] = useState<TaskStatus | null>(null);

  const changeStatus = async (status: TaskStatus) => {
    if (!projectId || !taskId || !data) return;
    const prev = data.task.status;
    setOptimisticStatus(status);
    qc.setQueryData(['task', projectId, taskId], (old: typeof data | undefined) => {
      if (!old) return old;
      return { ...old, task: { ...old.task, status } };
    });
    try {
      await api.patchTask(projectId, taskId, { status });
      qc.invalidateQueries({ queryKey: ['overview'] });
      toast.add('success', `状态已更新为${statusLabels[status]}`);
    } catch {
      setOptimisticStatus(prev);
      qc.setQueryData(['task', projectId, taskId], (old: typeof data | undefined) => {
        if (!old) return old;
        return { ...old, task: { ...old.task, status: prev } };
      });
      toast.add('error', '状态更新失败');
    } finally {
      setOptimisticStatus(null);
    }
  };

  if (isLoading) return <div className="text-neutral-400">加载中...</div>;
  if (error) return <div className="text-red-500">错误：{error.message}</div>;
  if (!data) return null;

  const { task, taskDir, prd, design, implement } = data;
  const currentStatus = optimisticStatus ?? task.status;
  const docMap = { prd, design, implement };
  const activeContent = activeDoc === 'evidence' ? null : docMap[activeDoc];
  const statusLabels: Record<string, string> = { planning: '规划中', in_progress: '进行中', completed: '已完成' };

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <Link to={`/projects/${task.projectId}`} className="flex items-center gap-1 text-xs text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100">
          <ChevronLeft className="w-3.5 h-3.5" /> {task.projectId}
        </Link>
        <h1 className="text-lg font-semibold">{task.title}</h1>
        <div className="flex flex-wrap gap-2 items-center">
          <span className={cn('inline-block px-2 py-0.5 rounded text-xs', statusColor(currentStatus))}>{statusLabels[currentStatus] ?? currentStatus}</span>
          <span className={cn('inline-block px-2 py-0.5 rounded text-xs font-mono', priorityColor(task.priority))}>{task.priority}</span>
          <span className="text-xs text-neutral-400">{task.assignee}</span>
          {task.branch && <span className="flex items-center gap-0.5 text-xs text-neutral-400"><GitBranch className="w-3 h-3" />{task.branch}</span>}
          {task.pr_url && <a href={task.pr_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-0.5 text-xs text-blue-500 hover:underline"><ExternalLink className="w-3 h-3" />PR</a>}
          <span className="text-xs text-neutral-400">{formatDate(task.createdAt)}</span>
          {task.completedAt && <span className="text-xs text-neutral-400">→ {formatDate(task.completedAt)}</span>}
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-neutral-400">状态：</span>
          {(['planning', 'in_progress', 'completed'] as TaskStatus[]).map((s) => (
            <button key={s} onClick={() => changeStatus(s)} disabled={optimisticStatus !== null || currentStatus === s}
              className={cn('px-2.5 py-1 rounded-lg text-xs', currentStatus === s ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40')}>
              {statusLabels[s]}
            </button>
          ))}
        </div>
        {taskDir && (
          <div className="flex items-center gap-2 text-xs text-neutral-400">
            <code className="break-all">{taskDir}</code>
            <button onClick={() => navigator.clipboard?.writeText(taskDir)} className="p-1 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800" title="复制">
              <Copy className="w-3 h-3" />
            </button>
          </div>
        )}
      </header>

      <nav className="flex gap-1 border-b border-neutral-200 dark:border-neutral-800">
        {(['prd', 'design', 'implement'] as const).map((id) => {
          if (!docMap[id]) return null;
          const labels = { prd: '需求', design: '设计', implement: '实施' };
          return (
            <button key={id} onClick={() => setActiveDoc(id)}
              className={cn('px-3 py-2 text-sm border-b-2 -mb-px', activeDoc === id ? 'border-neutral-900 dark:border-white font-medium' : 'border-transparent text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100')}>
              {labels[id]}
            </button>
          );
        })}
        <button onClick={() => setActiveDoc('evidence')}
          className={cn('px-3 py-2 text-sm border-b-2 -mb-px', activeDoc === 'evidence' ? 'border-neutral-900 dark:border-white font-medium' : 'border-transparent text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100')}>
          证据
        </button>
      </nav>

      <div>
        {activeDoc === 'evidence' ? (
          <EvidencePanel projectId={task.projectId} taskId={task.id} />
        ) : activeContent ? (
          <MarkdownViewer content={activeContent} />
        ) : (
          <div className="text-neutral-400 text-sm">未找到 {activeDoc}.md</div>
        )}
      </div>

      {(task.subtasks.length > 0 || task.children.length > 0) && (
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-4">
          <div className="text-sm font-medium mb-2">子任务</div>
          <ul className="space-y-1">
            {[...task.subtasks, ...task.children].map((id, i) => (
              <li key={i}><Link to={`/tasks/${task.projectId}/${id}`} className="text-sm text-blue-500 hover:underline">{id}</Link></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
