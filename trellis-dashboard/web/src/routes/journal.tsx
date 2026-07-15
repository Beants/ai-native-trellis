import { useQuery } from '@tanstack/react-query';
import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Search, GitCommit, Activity, Users, Radio, ChevronDown, ChevronUp, Filter } from 'lucide-react';
import { api } from '@/lib/api';
import { formatRelativeTime } from '@/lib/format';
import { MarkdownViewer } from '@/components/MarkdownViewer';
import type { ParsedSession, ActivityItem, MemSession, ChannelInfo, DeveloperInfo } from '@/types/api';

const cn = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

type TabId = 'sessions' | 'activity' | 'search' | 'mem' | 'channels';

export default function Journal() {
  const [tab, setTab] = useState<TabId>('sessions');
  const [developerFilter, setDeveloperFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');

  const journalQuery = useQuery({
    queryKey: ['journal', developerFilter],
    queryFn: () => api.getJournal(developerFilter ? { developer: developerFilter } : undefined),
  });

  const developersQuery = useQuery({
    queryKey: ['journal-developers'],
    queryFn: api.getJournalDevelopers,
  });

  if (journalQuery.isLoading) return <div className="text-neutral-400">加载中...</div>;
  if (journalQuery.error) return <div className="text-red-500 text-sm">错误：{journalQuery.error.message}</div>;

  const entries = journalQuery.data?.entries ?? [];
  const developers = developersQuery.data?.developers ?? [];

  if (entries.length === 0 && developers.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-lg font-semibold">日志</h1>
        <div className="text-neutral-400 text-sm">暂无日志记录</div>
      </div>
    );
  }

  const allSessions = entries.flatMap((e) =>
    e.sessions.map((s) => ({ ...s, projectId: e.projectId, projectName: e.projectName, developer: e.developer }))
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">日志</h1>
        <span className="text-xs text-neutral-400">{allSessions.length} 个会话 · {developers.length} 个开发者</span>
      </div>

      {developers.length > 0 && (
        <DeveloperFilterBar
          developers={developers}
          selected={developerFilter}
          onSelect={setDeveloperFilter}
        />
      )}

      <nav className="flex gap-1 border-b border-neutral-200 dark:border-neutral-800 overflow-x-auto">
        {([
          { id: 'sessions' as const, label: '会话', icon: BookOpen, count: allSessions.length as number | undefined },
          { id: 'activity' as const, label: '活动流', icon: Activity, count: undefined as number | undefined },
          { id: 'search' as const, label: '搜索', icon: Search, count: undefined as number | undefined },
          { id: 'mem' as const, label: '跨平台', icon: Radio, count: undefined as number | undefined },
          { id: 'channels' as const, label: '频道', icon: Users, count: undefined as number | undefined },
        ]).map(({ id, label, icon: Icon, count }) => (
          <button key={id} onClick={() => setTab(id)}
            className={cn('flex items-center gap-1.5 px-3 py-2 text-sm border-b-2 -mb-px whitespace-nowrap',
              tab === id ? 'border-neutral-900 dark:border-white font-medium' : 'border-transparent text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100')}>
            <Icon className="w-3.5 h-3.5" />
            {label}
            {count !== undefined && <span className="text-xs text-neutral-400">({count})</span>}
          </button>
        ))}
      </nav>

      {tab === 'sessions' && <SessionsTab entries={entries} />}
      {tab === 'activity' && <ActivityTab projectFilter={undefined} />}
      {tab === 'search' && <SearchTab />}
      {tab === 'mem' && <MemTab />}
      {tab === 'channels' && <ChannelsTab />}
    </div>
  );
}

function DeveloperFilterBar({ developers, selected, onSelect }: { developers: DeveloperInfo[]; selected: string; onSelect: (dev: string) => void }) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <Filter className="w-3.5 h-3.5 text-neutral-400" />
      <button onClick={() => onSelect('')}
        className={cn('px-2.5 py-1 rounded-lg text-xs', !selected ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'border border-neutral-200 dark:border-neutral-800')}>
        全部
      </button>
      {developers.map((d) => (
        <button key={`${d.projectId}-${d.developer}`} onClick={() => onSelect(d.developer)}
          className={cn('px-2.5 py-1 rounded-lg text-xs', selected === d.developer ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'border border-neutral-200 dark:border-neutral-800')}>
          {d.developer} <span className="text-neutral-400 ml-1">{d.sessionCount}</span>
        </button>
      ))}
    </div>
  );
}

function SessionsTab({ entries }: { entries: import('@/types/api').JournalEntry[] }) {
  const allSessions = entries.flatMap((e) =>
    e.sessions.map((s) => ({ ...s, projectId: e.projectId, projectName: e.projectName, developer: e.developer, fileName: e.fileName }))
  );

  if (allSessions.length === 0) {
    return <div className="text-neutral-400 text-sm py-8 text-center">无匹配会话</div>;
  }

  return (
    <div className="space-y-3">
      {allSessions.map((s, i) => (
        <SessionCard key={i} session={s} />
      ))}
    </div>
  );
}

function SessionCard({ session }: { session: ParsedSession & { projectId: string; projectName: string; developer: string; fileName: string } }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-hidden">
      <div className="p-4">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-mono text-neutral-400">#{session.sessionNumber}</span>
              <Link to={`/projects/${session.projectId}`} className="text-xs text-neutral-500 hover:text-blue-500">{session.projectName}</Link>
              <span className="text-xs text-neutral-400">{session.developer}</span>
              {session.branch && <span className="text-xs text-neutral-400 font-mono">{session.branch}</span>}
              <span className="text-xs text-neutral-400 ml-auto">{session.date || formatRelativeTime(session.date)}</span>
            </div>
            <h3 className="text-sm font-medium mb-1">{session.title}</h3>
            {session.summary && (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 line-clamp-2">{session.summary}</p>
            )}
          </div>
        </div>

        {session.commitHashes.length > 0 && (
          <div className="flex items-center gap-1.5 mt-2 flex-wrap">
            <GitCommit className="w-3 h-3 text-neutral-400" />
            {session.commitHashes.slice(0, 5).map((h) => (
              <code key={h} className="text-xs text-neutral-400 font-mono bg-neutral-100 dark:bg-neutral-800 px-1.5 py-0.5 rounded">{h}</code>
            ))}
            {session.commitHashes.length > 5 && <span className="text-xs text-neutral-400">+{session.commitHashes.length - 5}</span>}
          </div>
        )}

        {session.rawMarkdown && (
          <button onClick={() => setExpanded(!expanded)}
            className="flex items-center gap-1 text-xs text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 mt-2">
            {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            {expanded ? '收起详情' : '展开详情'}
          </button>
        )}
      </div>

      {expanded && session.rawMarkdown && (
        <div className="border-t border-neutral-200 dark:border-neutral-800 p-4 max-h-96 overflow-y-auto">
          <MarkdownViewer content={session.rawMarkdown} />
        </div>
      )}
    </div>
  );
}

function ActivityTab({ projectFilter }: { projectFilter: string | undefined }) {
  const { data, isLoading } = useQuery({
    queryKey: ['activity', projectFilter],
    queryFn: () => api.getActivity(projectFilter ? { project: projectFilter } : undefined),
  });

  if (isLoading) return <div className="text-neutral-400 text-sm">加载活动流...</div>;

  const items = data?.items ?? [];
  if (items.length === 0) return <div className="text-neutral-400 text-sm py-8 text-center">暂无活动</div>;

  const kindIcons: Record<string, string> = {
    'journal-session': '📝',
    'gate-result': '🔍',
    'task-status': '✓',
    'mem-session': '💬',
    'channel-event': '📡',
  };

  return (
    <div className="space-y-1">
      {items.map((item, i) => (
        <ActivityRow key={i} item={item} icon={kindIcons[item.kind] || '•'} />
      ))}
    </div>
  );
}

function ActivityRow({ item, icon }: { item: ActivityItem; icon: string }) {
  return (
    <div className="flex items-start gap-2 py-2 border-b border-neutral-100 dark:border-neutral-900 last:border-0">
      <span className="text-sm shrink-0">{icon}</span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <Link to={`/projects/${item.projectId}`} className="text-xs text-neutral-500 hover:text-blue-500">{item.projectName}</Link>
          {item.developer && <span className="text-xs text-neutral-400">{item.developer}</span>}
          <span className="text-xs text-neutral-400 ml-auto">{item.ts}</span>
        </div>
        <p className="text-sm text-neutral-700 dark:text-neutral-300 truncate">{item.title}</p>
        {item.detail && <p className="text-xs text-neutral-400 truncate mt-0.5">{item.detail}</p>}
      </div>
    </div>
  );
}

function SearchTab() {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  useMemo(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 300);
    return () => clearTimeout(t);
  }, [query]);

  const { data, isLoading } = useQuery({
    queryKey: ['journal-search', debouncedQuery],
    queryFn: () => api.searchJournal(debouncedQuery),
    enabled: debouncedQuery.length >= 2,
  });

  const results = data?.results ?? [];

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索会话标题、摘要、任务名..."
          className="w-full pl-9 pr-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-transparent text-sm"
        />
      </div>

      {isLoading && <div className="text-neutral-400 text-sm">搜索中...</div>}

      {!isLoading && debouncedQuery.length >= 2 && results.length === 0 && (
        <div className="text-neutral-400 text-sm py-4 text-center">无匹配结果</div>
      )}

      <div className="space-y-2">
        {results.map((r, i) => (
          <Link key={i} to={`/projects/${r.projectId}`}
            className="block rounded-lg border border-neutral-200 dark:border-neutral-800 p-3 hover:border-neutral-300 dark:hover:border-neutral-700 transition">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-mono text-neutral-400">#{r.sessionNumber}</span>
              <span className="text-xs text-neutral-500">{r.projectName}</span>
              <span className="text-xs text-neutral-400">{r.developer}</span>
              <span className="text-xs text-neutral-400 ml-auto">{r.date}</span>
            </div>
            <p className="text-sm font-medium">{r.title}</p>
            <p className="text-xs text-neutral-400 mt-1">{r.snippet}</p>
            {r.commitHashes.length > 0 && (
              <div className="flex gap-1 mt-1">
                {r.commitHashes.slice(0, 3).map((h) => (
                  <code key={h} className="text-xs text-neutral-400 font-mono">{h}</code>
                ))}
              </div>
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}

function MemTab() {
  const { data, isLoading } = useQuery({
    queryKey: ['mem-sessions'],
    queryFn: () => api.getMemSessions(),
  });

  if (isLoading) return <div className="text-neutral-400 text-sm">加载跨平台会话...</div>;

  if (data?.error) {
    return (
      <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/20 p-4">
        <p className="text-sm text-amber-700 dark:text-amber-300">⚠ {data.error}</p>
        <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">trellis mem 可能未安装或平台 reader 不可用</p>
      </div>
    );
  }

  const sessions = data?.sessions ?? [];
  if (sessions.length === 0) {
    return <div className="text-neutral-400 text-sm py-8 text-center">暂无跨平台会话记录</div>;
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-neutral-400 mb-2">来自 trellis mem list — 跨 Claude / Codex / OpenCode 的会话</p>
      {sessions.map((s, i) => (
        <MemRow key={i} session={s} />
      ))}
    </div>
  );
}

function MemRow({ session }: { session: MemSession }) {
  const platformColors: Record<string, string> = {
    claude: 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300',
    codex: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
    opencode: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  };

  return (
    <div className="flex items-center gap-3 py-2 border-b border-neutral-100 dark:border-neutral-900 last:border-0">
      <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', platformColors[session.platform] || 'bg-neutral-100 text-neutral-500')}>
        {session.platform}
      </span>
      <div className="flex-1 min-w-0">
        <code className="text-xs text-neutral-400 font-mono truncate">{session.sessionId}</code>
        <p className="text-xs text-neutral-400 truncate">{session.cwd}</p>
      </div>
      <span className="text-xs text-neutral-400">{session.messageCount} msgs</span>
      <span className="text-xs text-neutral-400">{formatRelativeTime(session.startedAt)}</span>
    </div>
  );
}

function ChannelsTab() {
  const { data, isLoading } = useQuery({
    queryKey: ['channels'],
    queryFn: api.getChannels,
  });

  if (isLoading) return <div className="text-neutral-400 text-sm">加载频道...</div>;

  const channels = data?.channels ?? [];
  if (channels.length === 0) {
    return (
      <div className="text-center py-8">
        <Users className="w-8 h-8 mx-auto text-neutral-300 dark:text-neutral-700 mb-2" />
        <p className="text-sm text-neutral-400">无活跃频道</p>
        <p className="text-xs text-neutral-400 mt-1">使用 trellis channel create 创建多 agent 协作频道</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {channels.map((ch, i) => (
        <ChannelRow key={i} channel={ch} />
      ))}
    </div>
  );
}

function ChannelRow({ channel }: { channel: ChannelInfo }) {
  return (
    <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 p-3">
      <div className="flex items-center gap-2 mb-1">
        <Radio className="w-3.5 h-3.5 text-neutral-400" />
        <span className="text-sm font-medium">{channel.channelName}</span>
        <span className="text-xs text-neutral-400">{channel.eventCount} events</span>
        {channel.lastEvent && <span className="text-xs text-neutral-400 ml-auto">{formatRelativeTime(channel.lastEvent)}</span>}
      </div>
      <p className="text-xs text-neutral-400 truncate">{channel.project}</p>
    </div>
  );
}
