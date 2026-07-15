const cn = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-neutral-200 dark:bg-neutral-800', className)} />;
}

export function ProjectCardSkeleton() {
  return (
    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-4 w-16" />
      </div>
      <div className="flex gap-4">
        <Skeleton className="h-3 w-12" />
        <Skeleton className="h-3 w-12" />
        <Skeleton className="h-3 w-12" />
      </div>
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-3/4" />
    </div>
  );
}

export function TableRowSkeleton({ cols = 6 }: { cols?: number }) {
  return (
    <tr className="border-b border-neutral-100 dark:border-neutral-800/50">
      {Array.from({ length: cols }).map((_, i) => (
        <td key={i} className="px-4 py-2"><Skeleton className="h-4 w-full" /></td>
      ))}
    </tr>
  );
}
