import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useUiStore } from '@/stores';

export function useOverview() {
  const { autoRefresh, intervalSeconds } = useUiStore();
  return useQuery({
    queryKey: ['overview'],
    queryFn: api.getOverview,
    refetchInterval: autoRefresh ? intervalSeconds * 1000 : false,
    refetchOnWindowFocus: true,
  });
}

export function useProject(projectId: string | undefined) {
  const { autoRefresh, intervalSeconds } = useUiStore();
  return useQuery({
    queryKey: ['project', projectId],
    queryFn: () => api.getProject(projectId!),
    enabled: !!projectId,
    refetchInterval: autoRefresh ? intervalSeconds * 1000 : false,
  });
}

export function useTask(projectId: string | undefined, taskId: string | undefined) {
  return useQuery({
    queryKey: ['task', projectId, taskId],
    queryFn: () => api.getTask(projectId!, taskId!),
    enabled: !!projectId && !!taskId,
  });
}

export function useConfig() {
  return useQuery({
    queryKey: ['config'],
    queryFn: api.getConfig,
    staleTime: Infinity,
  });
}
