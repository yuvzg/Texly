import { apiClient } from './api-client';
import type {
  CreateProjectInviteRequest,
  ProjectInviteDTO,
  ProjectMemberDTO,
  ProjectRole,
  WorkspaceMemberDTO,
  WorkspaceRole,
} from '@texly/shared';

export function fetchProjectMembers(projectId: string): Promise<ProjectMemberDTO[]> {
  return apiClient.get<ProjectMemberDTO[]>(`/projects/${projectId}/members`);
}

export function updateProjectMemberRole(
  projectId: string,
  userId: string,
  role: ProjectRole,
): Promise<ProjectMemberDTO> {
  return apiClient.patch<ProjectMemberDTO>(`/projects/${projectId}/members/${userId}`, { role });
}

export function removeProjectMember(
  projectId: string,
  userId: string,
): Promise<{ removed: boolean }> {
  return apiClient.delete<{ removed: boolean }>(`/projects/${projectId}/members/${userId}`);
}

export function fetchProjectInvites(projectId: string): Promise<ProjectInviteDTO[]> {
  return apiClient.get<ProjectInviteDTO[]>(`/projects/${projectId}/invites`);
}

export function createProjectInvite(
  projectId: string,
  payload: CreateProjectInviteRequest,
): Promise<ProjectInviteDTO> {
  return apiClient.post<ProjectInviteDTO>(`/projects/${projectId}/invites`, payload);
}

export function resendProjectInvite(
  projectId: string,
  inviteId: string,
): Promise<ProjectInviteDTO> {
  return apiClient.post<ProjectInviteDTO>(`/projects/${projectId}/invites/${inviteId}/resend`);
}

export function revokeProjectInvite(
  projectId: string,
  inviteId: string,
): Promise<{ revoked: boolean }> {
  return apiClient.delete<{ revoked: boolean }>(`/projects/${projectId}/invites/${inviteId}`);
}

export function acceptProjectInvite(
  token: string,
): Promise<{ projectId: string; workspaceId: string; role: ProjectRole }> {
  return apiClient.post<{ projectId: string; workspaceId: string; role: ProjectRole }>(
    '/projects/invites/accept',
    { token },
  );
}

export function fetchWorkspaceMembers(workspaceId: string): Promise<WorkspaceMemberDTO[]> {
  return apiClient.get<WorkspaceMemberDTO[]>(`/workspaces/${workspaceId}/members`);
}

export function updateWorkspaceMemberRole(
  workspaceId: string,
  userId: string,
  role: WorkspaceRole,
): Promise<WorkspaceMemberDTO> {
  return apiClient.patch<WorkspaceMemberDTO>(`/workspaces/${workspaceId}/members/${userId}`, {
    role,
  });
}

export function removeWorkspaceMember(
  workspaceId: string,
  userId: string,
): Promise<{ removed: boolean }> {
  return apiClient.delete<{ removed: boolean }>(`/workspaces/${workspaceId}/members/${userId}`);
}
