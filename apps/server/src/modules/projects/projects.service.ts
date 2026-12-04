import crypto from 'node:crypto';
import type { ProjectsRepository, ListProjectsOptions } from './projects.repository.js';
import type { ProjectsCollaborationRepository } from './projects-collaboration.repository.js';
import type { WorkspacesRepository } from '../workspaces/workspaces.repository.js';
import type { RealtimeEmitter } from '../../realtime/realtime-emitter.js';
import type { EmailService } from '../email/email.service.js';
import type { ProjectRole } from '@texly/db';
import type {
  BibTool,
  CreateProjectRequest,
  Engine,
  ProjectDTO,
  ProjectInviteDTO,
  ProjectMemberDTO,
} from '@texly/shared';
import { AppError } from '../../http/middleware/error-handler.js';
import { ErrorCodeEnum } from '@texly/shared';

export class ProjectsService {
  constructor(
    private readonly projectsRepository: ProjectsRepository,
    private readonly workspacesRepository: WorkspacesRepository,
    private readonly collaborationRepo?: ProjectsCollaborationRepository,
    private readonly realtimeEmitter?: RealtimeEmitter,
    private readonly emailService?: EmailService,
    private readonly webAppUrl = 'http://localhost:3000',
  ) {}

  public async createProject(userId: string, input: CreateProjectRequest): Promise<ProjectDTO> {
    let workspaceId = input.workspaceId;

    if (!workspaceId) {
      const personalWorkspace = await this.workspacesRepository.findPersonalWorkspace(userId);
      if (!personalWorkspace) {
        throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'No workspace found for user.');
      }
      workspaceId = personalWorkspace.id;
    }

    return this.projectsRepository.createProject({
      workspaceId,
      userId,
      name: input.name,
      description: input.description,
      template: input.template,
      engine: input.engine,
    });
  }

  public async listProjects(
    userId: string,
    options: ListProjectsOptions = {},
  ): Promise<ProjectDTO[]> {
    return this.projectsRepository.findProjectsByUser(userId, options);
  }

  public async getProject(projectId: string, userId: string): Promise<ProjectDTO> {
    const project = await this.projectsRepository.findProjectById(projectId, userId);
    if (!project) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Project not found.');
    }
    return project;
  }

  public async updateProject(
    projectId: string,
    userId: string,
    data: {
      name?: string | undefined;
      description?: string | null | undefined;
      engine?: Engine | undefined;
      bibTool?: BibTool | undefined;
      mainFileId?: string | null | undefined;
      autoCompile?: boolean | undefined;
    },
  ): Promise<ProjectDTO> {
    return this.projectsRepository.updateProject(projectId, userId, data);
  }

  public async deleteProject(projectId: string, userId: string): Promise<void> {
    await this.projectsRepository.deleteProject(projectId, userId);
  }

  private requireCollabRepo(): ProjectsCollaborationRepository {
    if (!this.collaborationRepo) {
      throw new AppError(
        ErrorCodeEnum.BAD_REQUEST,
        500,
        'Project collaboration repository is not configured.',
      );
    }
    return this.collaborationRepo;
  }

  public async listMembers(projectId: string, userId: string): Promise<ProjectMemberDTO[]> {
    return this.requireCollabRepo().listMembers(projectId, userId);
  }

  public async updateMemberRole(
    projectId: string,
    actorId: string,
    targetUserId: string,
    role: ProjectRole,
  ): Promise<ProjectMemberDTO> {
    const updated = await this.requireCollabRepo().updateMemberRole(
      projectId,
      actorId,
      targetUserId,
      role,
    );

    if (this.realtimeEmitter) {
      await this.realtimeEmitter.emitMemberUpdated({
        eventId: crypto.randomUUID(),
        type: 'workspace:member_updated',
        projectId,
        userId: targetUserId,
        role,
        timestamp: new Date().toISOString(),
      });
    }

    return updated;
  }

  public async removeMember(
    projectId: string,
    actorId: string,
    targetUserId: string,
  ): Promise<void> {
    await this.requireCollabRepo().removeMember(projectId, actorId, targetUserId);
    if (this.realtimeEmitter) {
      await this.realtimeEmitter.revokeUserProjectAccess(targetUserId, projectId);
    }
  }

  public async listInvites(projectId: string, actorId: string): Promise<ProjectInviteDTO[]> {
    return this.requireCollabRepo().listInvites(projectId, actorId);
  }

  public async createInvite(
    projectId: string,
    actorId: string,
    email: string,
    role: 'EDITOR' | 'COMMENTER' | 'VIEWER',
    originUrl?: string,
  ): Promise<ProjectInviteDTO> {
    const { invite, rawToken, projectName } = await this.requireCollabRepo().createInvite(
      projectId,
      actorId,
      email,
      role,
    );
    await this.dispatchInviteEmail(invite.email, projectName, role, rawToken, originUrl);
    return invite;
  }

  public async resendInvite(
    projectId: string,
    actorId: string,
    inviteId: string,
    originUrl?: string,
  ): Promise<ProjectInviteDTO> {
    const { invite, rawToken, projectName } = await this.requireCollabRepo().resendInvite(
      projectId,
      actorId,
      inviteId,
    );
    await this.dispatchInviteEmail(invite.email, projectName, invite.role, rawToken, originUrl);
    return invite;
  }

  public async revokeInvite(projectId: string, actorId: string, inviteId: string): Promise<void> {
    await this.requireCollabRepo().revokeInvite(projectId, actorId, inviteId);
  }

  public async acceptInvite(
    userId: string,
    token: string,
  ): Promise<{ projectId: string; workspaceId: string; role: ProjectRole }> {
    const accepted = await this.requireCollabRepo().acceptInvite(userId, token);
    if (this.realtimeEmitter) {
      await this.realtimeEmitter.emitMemberUpdated({
        eventId: crypto.randomUUID(),
        type: 'workspace:member_updated',
        projectId: accepted.projectId,
        workspaceId: accepted.workspaceId,
        userId,
        role: accepted.role,
        timestamp: new Date().toISOString(),
      });
    }
    return accepted;
  }

  private async dispatchInviteEmail(
    email: string,
    projectName: string,
    role: string,
    rawToken: string,
    originUrl?: string,
  ): Promise<void> {
    if (!this.emailService) return;
    await this.emailService.sendProjectInviteEmail(email, projectName, role, rawToken, originUrl);
  }
}
