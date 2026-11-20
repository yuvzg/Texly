import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { ProjectDTO, WorkspaceWithRoleDTO, CreateProjectRequest } from '@texly/shared';
import { fetchProjects, fetchProject, createProject } from '@/lib/projects';
import { fetchWorkspaces } from '@/lib/workspaces';

export const PROJECT_QUERY_KEYS = {
  all: (workspaceId?: string | undefined) => ['projects', workspaceId ?? 'all'] as const,
  detail: (projectId: string) => ['project', projectId] as const,
  workspaces: () => ['workspaces'] as const,
};

/**
 * Retrieves the projects accessible by the authenticated user, optionally filtered by workspace.
 */
export function useProjects(workspaceId?: string | undefined) {
  return useQuery<ProjectDTO[], Error>({
    queryKey: PROJECT_QUERY_KEYS.all(workspaceId),
    queryFn: () => fetchProjects(workspaceId ? { workspaceId } : undefined),
    staleTime: 10000,
  });
}

/**
 * Retrieves details for a specific project.
 */
export function useProject(projectId: string | null | undefined) {
  return useQuery<ProjectDTO, Error>({
    queryKey: PROJECT_QUERY_KEYS.detail(projectId ?? ''),
    queryFn: () => fetchProject(projectId!),
    enabled: Boolean(projectId),
    staleTime: 10000,
  });
}

/**
 * Retrieves available workspaces.
 */
export function useWorkspaces() {
  return useQuery<WorkspaceWithRoleDTO[], Error>({
    queryKey: PROJECT_QUERY_KEYS.workspaces(),
    queryFn: () => fetchWorkspaces(),
    staleTime: 30000,
  });
}

/**
 * Mutation to create a new project.
 */
export function useCreateProject() {
  const queryClient = useQueryClient();

  return useMutation<ProjectDTO, Error, CreateProjectRequest>({
    mutationFn: (data) => createProject(data),
    onSuccess: (newProject) => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      if (newProject.workspaceId) {
        void queryClient.invalidateQueries({
          queryKey: PROJECT_QUERY_KEYS.all(newProject.workspaceId),
        });
      }
    },
  });
}

