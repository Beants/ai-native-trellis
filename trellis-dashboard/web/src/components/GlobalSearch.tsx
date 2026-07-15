import { useState, useRef, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { SearchResult } from '@/types/api';

type SourceFilter = 'all' | 'task' | 'spec' | 'journal';

const FILTERS: { key: SourceFilter; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'task', label: '任务' },
  { key: 'spec', label: '规格' },
  { key: 'journal', label: '日志' },
];

const SOURCE_BADGE: Record<string, string> = {
  task: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  spec: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
  journal: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
};

const GROUP_LABEL: Record<string, string> = { task: '任务', spec: '规格', journal: '日志' };

function resultLink(r: SearchResult): string {
  if (r.source === 'task' && r.taskId) return `/tasks/${r.projectId}/${r.taskId}`;
  if (r.source === 'spec' && r.path) {
    const parts = r.path.split('/');
    const pkg = parts[parts.length - 2] ?? '';
    const file = parts[parts.length - 1] ?? '';
    return `/projects/${r.projectId}/spec/${pkg}/${file}`;
  }
  return '/journal';
}

export function GlobalSearch() {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [source, setSource] = useState<SourceFilter>('all');
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(q), 300);
    return () => clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const { data } = useQuery({
    queryKey: ['search', debounced, source],
    queryFn: () => api.search(debounced, source),
    enabled: debounced.length >= 2,
  });

  const results = data?.results ?? [];
  const grouped = useMemo(() => {
    const g: Record<'task' | 'spec' | 'journal', SearchResult[]> = { task: [], spec: [], journal: [] };
    for (const r of results) g[r.source].push(r);
    return g;
  }, [results]);

  return (
    <div ref={ref} className="relative" data-testid="global-search">
      <input
        type="search"
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        placeholder="搜索任务/规格/日志..."
        className="w-56 px-2 py-1 text-xs border rounded focus:w-72 transition-all dark:bg-neutral-800 dark:border-neutral-700 dark:text-neutral-100"
      />
      {open && debounced.length >= 2 && (
        <div className="absolute right-0 top-full mt-1 w-[28rem] max-h-[28rem] overflow-auto bg-white dark:bg-neutral-900 border rounded shadow-lg z-50">
          <div className="flex items-center gap-1 px-2 py-1.5 border-b" data-testid="search-filters">
            {FILTERS.map((f) => (
              <button key={f.key} onClick={() => setSource(f.key)}
                className={`px-2 py-0.5 rounded text-xs ${source === f.key ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'}`}>
                {f.label}
              </button>
            ))}
            <span className="ml-auto text-xs text-neutral-400">{results.length} 条</span>
          </div>
          {results.length === 0 ? (
            <div className="px-3 py-4 text-sm text-neutral-400 text-center">无匹配结果</div>
          ) : (
            (['task', 'spec', 'journal'] as const).map((s) =>
              grouped[s].length > 0 ? (
                <div key={s}>
                  <div className="px-3 py-1 text-xs text-neutral-400 bg-neutral-50 dark:bg-neutral-800/50">
                    {GROUP_LABEL[s]} · {grouped[s].length}
                  </div>
                  {grouped[s].map((r, i) => (
                    <Link key={`${s}-${i}`} to={resultLink(r)}
                      onClick={() => { setOpen(false); setQ(''); }}
                      className="block px-3 py-2 hover:bg-neutral-50 dark:hover:bg-neutral-800 border-b last:border-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-neutral-400">{r.projectId}</span>
                        <span className={`text-xs px-1.5 py-0.5 rounded ${SOURCE_BADGE[s]}`}>{r.source}</span>
                        <span className="text-sm font-medium truncate flex-1">{r.title}</span>
                      </div>
                      {r.snippet && (
                        <div className="text-xs text-neutral-500 mt-0.5 line-clamp-2" dangerouslySetInnerHTML={{ __html: highlightSnippet(r.snippet, q) }} />
                      )}
                      {r.path && <code className="block text-xs text-neutral-400 truncate mt-0.5">{r.path}</code>}
                    </Link>
                  ))}
                </div>
              ) : null,
            )
          )}
        </div>
      )}
    </div>
  );
}

function highlightSnippet(snippet: string, query: string): string {
  if (!query.trim()) return snippet;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return snippet.replace(new RegExp(`(${escaped})`, 'gi'), '<mark class="bg-yellow-200 dark:bg-yellow-800/50 text-neutral-900 dark:text-yellow-200 rounded px-0.5">$1</mark>');
}
