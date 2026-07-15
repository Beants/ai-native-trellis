import { useEffect, useState } from 'react';
import { Routes, Route, Link, NavLink } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Sun, Moon, RefreshCw, LayoutGrid, ListTodo, Calendar, BookOpen, Settings as SettingsIcon } from 'lucide-react';
import { api } from '@/lib/api';
import { useOverview } from '@/hooks';
import { useUiStore } from '@/stores';
import { formatRelativeTime } from '@/lib/format';
import { GlobalSearch } from '@/components/GlobalSearch';
import { ToastContainer } from '@/components/Toast';
import Overview from '@/routes/overview';
import AllTasks from '@/routes/all-tasks';
import ProjectDetail from '@/routes/project-detail';
import TaskDetail from '@/routes/task-detail';
import Settings from '@/routes/settings';
import Timeline from '@/routes/timeline';
import SpecDetail from '@/routes/spec-detail';
import Journal from '@/routes/journal';

const cn = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

const navItems = [
  { to: '/', label: '总览', icon: LayoutGrid, end: true },
  { to: '/tasks', label: '任务', icon: ListTodo, end: false },
  { to: '/timeline', label: '时间线', icon: Calendar, end: false },
  { to: '/journal', label: '日志', icon: BookOpen, end: false },
  { to: '/settings', label: '设置', icon: SettingsIcon, end: false },
];

export default function App() {
  const [dark, setDark] = useState(() => {
    try {
      const stored = localStorage.getItem('tdash-theme');
      if (stored) return stored === 'dark';
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try { localStorage.setItem('tdash-theme', dark ? 'dark' : 'light'); } catch { }
  }, [dark]);

  return (
    <div className="min-h-screen flex flex-col bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100">
      <header className="border-b border-neutral-200 dark:border-neutral-800 bg-white/80 dark:bg-neutral-900/80 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-6 h-14 flex items-center gap-2">
          <Link to="/" className="font-semibold text-sm tracking-tight mr-4">
            Trellis
          </Link>
          <nav className="flex items-center gap-0.5">
            {navItems.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end}
                className={({ isActive }) => cn(
                  'flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium',
                  isActive
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                )}>
                <Icon className="w-3.5 h-3.5" />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <GlobalSearch />
            <button onClick={() => setDark(d => !d)}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              data-testid="theme-toggle">
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <RefreshControl />
          </div>
        </div>
      </header>
      <main className="flex-1 max-w-7xl mx-auto w-full px-6 py-8">
        <Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/tasks" element={<AllTasks />} />
          <Route path="/timeline" element={<Timeline />} />
          <Route path="/journal" element={<Journal />} />
          <Route path="/projects/:projectId" element={<ProjectDetail />} />
          <Route path="/projects/:projectId/spec/:package/:fileName" element={<SpecDetail />} />
          <Route path="/tasks/:projectId/:taskId" element={<TaskDetail />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </main>
      <ToastContainer />
    </div>
  );
}

function RefreshControl() {
  const qc = useQueryClient();
  const { autoRefresh, intervalSeconds, toggleAutoRefresh } = useUiStore();
  const { data } = useOverview();

  return (
    <div className="flex items-center gap-2" data-testid="refresh-control">
      {data && (
        <span className="text-xs text-neutral-400 hidden lg:block">
          {formatRelativeTime(data.scannedAt)}
        </span>
      )}
      <button onClick={() => { qc.invalidateQueries(); api.refresh().catch(() => {}); }}
        className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800"
        data-testid="manual-refresh">
        <RefreshCw className="w-4 h-4" />
      </button>
      <label className="flex items-center gap-1 cursor-pointer">
        <input type="checkbox" checked={autoRefresh} onChange={toggleAutoRefresh} className="sr-only" data-testid="autorefresh-checkbox" />
        <span className={cn('text-xs', autoRefresh ? 'text-blue-500' : 'text-neutral-400')}>
          {autoRefresh ? `${intervalSeconds}s` : 'off'}
        </span>
      </label>
    </div>
  );
}
