import { useParams, Link } from 'react-router-dom';
import { ChevronLeft, FileText } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { MarkdownViewer } from '@/components/MarkdownViewer';

export default function SpecDetail() {
  const { projectId, package: pkg, fileName } = useParams<{ projectId: string; package: string; fileName: string }>();

  const { data, isLoading, error } = useQuery({
    queryKey: ['spec', projectId, pkg, fileName],
    queryFn: () => api.getSpec(projectId!, pkg!, fileName!),
    enabled: !!projectId && !!pkg && !!fileName,
  });

  if (isLoading) return <div className="text-neutral-400">加载中...</div>;
  if (error) return <div className="text-red-500">错误：{error.message}</div>;
  if (!data) return null;

  const displayName = fileName?.replace(/\.md$/i, '') ?? '';

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <Link to={`/projects/${projectId}`} className="flex items-center gap-1 text-xs text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100">
          <ChevronLeft className="w-3.5 h-3.5" /> {projectId}
        </Link>
        <h1 className="flex items-center gap-2 text-lg font-semibold">
          <FileText className="w-4 h-4 text-neutral-400" />
          <span className="text-neutral-400">{pkg} /</span> {displayName}
        </h1>
        <div className="text-xs text-neutral-400"><code className="font-mono">{data.filePath}</code></div>
      </header>
      <MarkdownViewer content={data.content} />
    </div>
  );
}
