import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Eye, EyeOff, FolderKanban, Network, RefreshCw, GitBranch, Boxes, Check } from 'lucide-react';
import { api } from '@/lib/api';
import { useToast } from '@/components/Toast';
import type { Config, ProjectRef } from '@/types/api';

const cn = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

export default function Settings() {
  const qc = useQueryClient();
  const { data: config, isLoading } = useQuery({ queryKey: ['config'], queryFn: api.getConfig });
  const [draft, setDraft] = useState<Config | null>(null);

  useEffect(() => { if (config) setDraft(config); }, [config]);

  const toast = useToast();
  const updateMutation = useMutation({
    mutationFn: (cfg: Config) => api.updateConfig(cfg),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['config'] }); qc.invalidateQueries({ queryKey: ['overview'] }); toast.add('success', '已保存'); },
    onError: (err: Error) => { toast.add('error', err.message); },
  });

  if (isLoading || !draft) return <div className="text-neutral-400">加载中...</div>;

  return (
    <div className="space-y-6 max-w-3xl">
      <h1 className="text-lg font-semibold">设置</h1>

      <ProjectSection config={draft} onChange={setDraft} onSave={() => updateMutation.mutate(draft)} saving={updateMutation.isPending} />
      <MulticaSection config={draft} onChange={setDraft} onSave={() => updateMutation.mutate(draft)} />
      <RefreshSection config={draft} onChange={setDraft} onSave={() => updateMutation.mutate(draft)} />
      <HiddenWorktreesSection config={draft} onChange={setDraft} onSave={() => updateMutation.mutate(draft)} />
      <MarketplaceSection config={draft} onChange={setDraft} onSave={() => updateMutation.mutate(draft)} />

      {updateMutation.isError && <div className="text-red-500 text-sm">保存失败：{(updateMutation.error as Error).message}</div>}
      {updateMutation.isSuccess && <div className="flex items-center gap-1 text-green-600 dark:text-green-400 text-sm"><Check className="w-4 h-4" /> 已保存</div>}
    </div>
  );
}

function Card({ icon, title, children, onSave, saving }: { icon: React.ReactNode; title: string; children: React.ReactNode; onSave?: () => void; saving?: boolean }) {
  return (
    <section className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2"><span className="text-neutral-400">{icon}</span><h2 className="text-sm font-medium">{title}</h2></div>
        {onSave && (
          <button onClick={onSave} disabled={saving}
            className="px-3 py-1 text-xs rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 disabled:opacity-40">
            {saving ? '保存中...' : '保存'}
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn('rounded-lg border border-neutral-200 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 px-3 py-1.5 text-sm outline-none focus:border-neutral-400', className)} />;
}

function ProjectSection({ config, onChange, onSave, saving }: { config: Config; onChange: (c: Config) => void; onSave: () => void; saving: boolean }) {
  const [name, setName] = useState('');
  const [path, setPath] = useState('');

  const add = () => {
    if (!name || !path) return;
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const ref: ProjectRef = { id, name, path, hidden: false };
    onChange({ ...config, projects: [...config.projects, ref] });
    setName(''); setPath('');
  };

  return (
    <Card icon={<FolderKanban className="w-4 h-4" />} title="项目" onSave={onSave} saving={saving}>
      <div className="flex gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="名称" className="w-28" />
        <Input value={path} onChange={(e) => setPath(e.target.value)} placeholder="/绝对/路径" className="flex-1" data-testid="new-project-path" />
        <button onClick={add} className="flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800"><Plus className="w-3.5 h-3.5" /> 添加</button>
      </div>
      {config.projects.length > 0 ? (
        <ul className="space-y-1">
          {config.projects.map((p) => (
            <li key={p.id} className="flex items-center gap-2 py-1.5 border-t border-neutral-100 dark:border-neutral-800/50">
              <span className="text-sm font-medium">{p.name}</span>
              <code className="text-xs text-neutral-400 flex-1 truncate">{p.path}</code>
              <button onClick={() => onChange({ ...config, projects: config.projects.map((x) => x.id === p.id ? { ...x, hidden: !x.hidden } : x) })}
                className={cn('p-1 rounded', p.hidden ? 'text-amber-500' : 'text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100')}>
                {p.hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
              <button onClick={() => onChange({ ...config, projects: config.projects.filter((x) => x.id !== p.id) })}
                className="p-1 rounded text-neutral-400 hover:text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
            </li>
          ))}
        </ul>
      ) : <div className="text-sm text-neutral-400">暂无项目</div>}
    </Card>
  );
}

function MulticaSection({ config, onChange, onSave }: { config: Config; onChange: (c: Config) => void; onSave: () => void }) {
  return (
    <Card icon={<Network className="w-4 h-4" />} title="Multica" onSave={onSave}>
      <label className="block text-sm"><span className="text-neutral-400">工作目录根</span>
        <Input value={config.multica.workspacesRoot} onChange={(e) => onChange({ ...config, multica: { workspacesRoot: e.target.value } })} className="w-full mt-1" />
      </label>
    </Card>
  );
}

function RefreshSection({ config, onChange, onSave }: { config: Config; onChange: (c: Config) => void; onSave: () => void }) {
  return (
    <Card icon={<RefreshCw className="w-4 h-4" />} title="自动刷新" onSave={onSave}>
      <label className="flex items-center gap-2 text-sm cursor-pointer">
        <input type="checkbox" checked={config.refresh.autoRefresh} onChange={(e) => onChange({ ...config, refresh: { ...config.refresh, autoRefresh: e.target.checked } })}
          data-testid="autorefresh-toggle" className="rounded" />
        <span>启用自动刷新</span>
      </label>
      <label className="block text-sm"><span className="text-neutral-400">刷新间隔</span>
        <select value={config.refresh.intervalSeconds} onChange={(e) => onChange({ ...config, refresh: { ...config.refresh, intervalSeconds: Number(e.target.value) } })}
          className="mt-1 rounded-lg border border-neutral-200 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 px-3 py-1.5 text-sm outline-none focus:border-neutral-400">
          <option value={10}>10 秒</option><option value={30}>30 秒</option><option value={60}>60 秒</option>
        </select>
      </label>
    </Card>
  );
}

function HiddenWorktreesSection({ config, onChange, onSave }: { config: Config; onChange: (c: Config) => void; onSave: () => void }) {
  return (
    <Card icon={<GitBranch className="w-4 h-4" />} title="隐藏的 Worktree" onSave={onSave}>
      {config.hiddenWorktrees.length > 0 ? (
        <ul className="space-y-1">
          {config.hiddenWorktrees.map((w, i) => (
            <li key={i} className="flex items-center gap-2 py-1.5 border-t border-neutral-100 dark:border-neutral-800/50">
              <code className="text-xs text-neutral-400 flex-1 truncate">{w}</code>
              <button onClick={() => onChange({ ...config, hiddenWorktrees: config.hiddenWorktrees.filter((_, j) => j !== i) })}
                className="text-xs text-blue-500 hover:underline">取消隐藏</button>
            </li>
          ))}
        </ul>
      ) : <div className="text-sm text-neutral-400">暂无</div>}
    </Card>
  );
}

function MarketplaceSection({ config, onChange, onSave }: { config: Config; onChange: (c: Config) => void; onSave: () => void }) {
  const mp = config.marketplace;
  return (
    <Card icon={<Boxes className="w-4 h-4" />} title="Marketplace 上游（定制 Workflow 检测）" onSave={onSave}>
      <p className="text-xs text-neutral-400">用于检测定制 workflow 与上游的漂移。本地路径优先（快、离线），留空则回退远程拉取。</p>
      <label className="block text-sm"><span className="text-neutral-400">源</span>
        <Input value={mp.source} onChange={(e) => onChange({ ...config, marketplace: { ...mp, source: e.target.value } })} className="w-full mt-1" data-testid="marketplace-source" />
      </label>
      <label className="block text-sm"><span className="text-neutral-400">本地路径（可选）</span>
        <Input value={mp.localPath ?? ''} onChange={(e) => onChange({ ...config, marketplace: { ...mp, localPath: e.target.value || undefined } })} placeholder="/path/to/marketplace" className="w-full mt-1" data-testid="marketplace-local-path" />
      </label>
      <label className="block text-sm"><span className="text-neutral-400">代理（仅 github/npm，如 http://localhost:7890）</span>
        <Input value={mp.proxy ?? ''} onChange={(e) => onChange({ ...config, marketplace: { ...mp, proxy: e.target.value || undefined } })} placeholder="http://localhost:7890" className="w-full mt-1" data-testid="marketplace-proxy" />
      </label>
    </Card>
  );
}
