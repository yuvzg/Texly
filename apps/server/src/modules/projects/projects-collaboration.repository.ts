import crypto from 'node:crypto';
import type { PrismaClient, ProjectRole } from '@texly/db';
import { withTransaction } from '@texly/db';
import { ErrorCodeEnum, type ProjectInviteDTO, type ProjectMemberDTO } from '@texly/shared';
import { AppError } from '../../http/middleware/error-handler.js';

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function hashInviteToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export class ProjectsCollaborationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private async requireMemberRole(projectId: string, userId: string): Promise<ProjectRole> {
    const member = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
      select: { role: true },
    });
    if (!member) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Project not found.');
    }
    return member.role;
  }

  public async listMembers(projectId: string, userId: string): Promise<ProjectMemberDTO[]> {
    await this.requireMemberRole(projectId, userId);

    const members = await this.prisma.projectMember.findMany({
      where: { projectId },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    return members.map((m) => ({
      userId: m.userId,
      name: m.user.name,
      email: m.user.email,
      role: m.role,
      since: m.createdAt.toISOString(),
    }));
  }

  public async updateMemberRole(
    projectId: string,
    actorId: string,
    targetUserId: string,
    role: ProjectRole,
  ): Promise<ProjectMemberDTO> {
    const actorRole = await this.requireMemberRole(projectId, actorId);
    if (actorRole !== 'OWNER') {
      throw new AppError(
        ErrorCodeEnum.FORBIDDEN,
        403,
        'Only project owners can update collaborator roles.',
      );
    }

    return withTransaction(this.prisma, async (tx) => {
      const target = await tx.projectMember.findUnique({
        where: { projectId_userId: { projectId, userId: targetUserId } },
        include: { user: { select: { id: true, name: true, email: true } } },
      });
      if (!target) {
        throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Project member not found.');
      }

      if (target.role === 'OWNER' && role !== 'OWNER') {
        const ownerCount = await tx.projectMember.count({
          where: { projectId, role: 'OWNER' },
        });
        if (ownerCount <= 1) {
          throw new AppError(
            ErrorCodeEnum.CONFLICT,
            409,
            'Cannot demote the last project owner.',
          );
        }
      }

      const updated = await tx.projectMember.update({
        where: { projectId_userId: { projectId, userId: targetUserId } },
        data: { role },
        include: { user: { select: { id: true, name: true, email: true } } },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'project.member.role_updated',
          targetType: 'project',
          targetId: projectId,
          metadata: { targetUserId, previousRole: target.role, newRole: role },
        },
      });

      return {
        userId: updated.userId,
        name: updated.user.name,
        email: updated.user.email,
        role: updated.role,
        since: updated.createdAt.toISOString(),
      };
    });
  }

  public async removeMember(
    projectId: string,
    actorId: string,
    targetUserId: string,
  ): Promise<void> {
    const actorRole = await this.requireMemberRole(projectId, actorId);
    if (actorRole !== 'OWNER' && actorId !== targetUserId) {
      throw new AppError(
        ErrorCodeEnum.FORBIDDEN,
        403,
        'Only project owners can remove collaborators.',
      );
    }

    await withTransaction(this.prisma, async (tx) => {
      const target = await tx.projectMember.findUnique({
        where: { projectId_userId: { projectId, userId: targetUserId } },
        select: { role: true },
      });
      if (!target) {
        throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Project member not found.');
      }

      if (target.role === 'OWNER') {
        const ownerCount = await tx.projectMember.count({
          where: { projectId, role: 'OWNER' },
        });
        if (ownerCount <= 1) {
          throw new AppError(
            ErrorCodeEnum.CONFLICT,
            409,
            'Cannot remove the last project owner.',
          );
        }
      }

      await tx.projectMember.delete({
        where: { projectId_userId: { projectId, userId: targetUserId } },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'project.member.removed',
          targetType: 'project',
          targetId: projectId,
          metadata: { targetUserId, previousRole: target.role },
        },
      });
    });
  }

  public async listInvites(projectId: string, actorId: string): Promise<ProjectInviteDTO[]> {
    const actorRole = await this.requireMemberRole(projectId, actorId);
    if (actorRole !== 'OWNER') {
      throw new AppError(
        ErrorCodeEnum.FORBIDDEN,
        403,
        'Only project owners can view project invitations.',
      );
    }

    const invites = await this.prisma.projectInvite.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
    });

    return invites.map((inv) => this.mapInvite(inv));
  }

  public async createInvite(
    projectId: string,
    actorId: string,
    email: string,
    role: 'EDITOR' | 'COMMENTER' | 'VIEWER',
  ): Promise<{ invite: ProjectInviteDTO; rawToken: string; projectName: string }> {
    const actorRole = await this.requireMemberRole(projectId, actorId);
    if (actorRole !== 'OWNER') {
      throw new AppError(
        ErrorCodeEnum.FORBIDDEN,
        403,
        'Only project owners can invite collaborators.',
      );
    }

    const normalizedEmail = email.trim().toLowerCase();
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashInviteToken(rawToken);
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

    return withTransaction(this.prisma, async (tx) => {
      const project = await tx.project.findUnique({
        where: { id: projectId },
        select: { id: true, name: true },
      });
      if (!project) {
        throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Project not found.');
      }

      const existingMember = await tx.projectMember.findFirst({
        where: {
          projectId,
          user: { email: normalizedEmail },
        },
        select: { userId: true },
      });
      if (existingMember) {
        throw new AppError(
          ErrorCodeEnum.CONFLICT,
          409,
          'This user is already a collaborator on the project.',
        );
      }

      // Revoke prior pending invites for the same email
      await tx.projectInvite.updateMany({
        where: { projectId, email: normalizedEmail, status: 'PENDING' },
        data: { status: 'REVOKED' },
      });

      const created = await tx.projectInvite.create({
        data: {
          projectId,
          invitedById: actorId,
          email: normalizedEmail,
          role,
          tokenHash,
          status: 'PENDING',
          expiresAt,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'project.invite.created',
          targetType: 'project',
          targetId: projectId,
          metadata: { inviteId: created.id, email: normalizedEmail, role },
        },
      });

      return {
        invite: this.mapInvite(created),
        rawToken,
        projectName: project.name,
      };
    });
  }

  public async resendInvite(
    projectId: string,
    actorId: string,
    inviteId: string,
  ): Promise<{ invite: ProjectInviteDTO; rawToken: string; projectName: string }> {
    const actorRole = await this.requireMemberRole(projectId, actorId);
    if (actorRole !== 'OWNER') {
      throw new AppError(
        ErrorCodeEnum.FORBIDDEN,
        403,
        'Only project owners can resend project invitations.',
      );
    }

    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashInviteToken(rawToken);
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

    return withTransaction(this.prisma, async (tx) => {
      const existing = await tx.projectInvite.findFirst({
        where: { id: inviteId, projectId },
        include: { project: { select: { name: true } } },
      });
      if (!existing) {
        throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Invitation not found.');
      }
      if (existing.status !== 'PENDING') {
        throw new AppError(
          ErrorCodeEnum.CONFLICT,
          409,
          `Cannot resend invitation in status '${existing.status}'.`,
        );
      }

      const updated = await tx.projectInvite.update({
        where: { id: existing.id },
        data: { tokenHash, expiresAt },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'project.invite.resent',
          targetType: 'project',
          targetId: projectId,
          metadata: { inviteId: updated.id, email: updated.email },
        },
      });

      return {
        invite: this.mapInvite(updated),
        rawToken,
        projectName: existing.project.name,
      };
    });
  }

  public async revokeInvite(projectId: string, actorId: string, inviteId: string): Promise<void> {
    const actorRole = await this.requireMemberRole(projectId, actorId);
    if (actorRole !== 'OWNER') {
      throw new AppError(
        ErrorCodeEnum.FORBIDDEN,
        403,
        'Only project owners can revoke project invitations.',
      );
    }

    await withTransaction(this.prisma, async (tx) => {
      const existing = await tx.projectInvite.findFirst({
        where: { id: inviteId, projectId },
        select: { id: true, status: true, email: true },
      });
      if (!existing) {
        throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Invitation not found.');
      }
      if (existing.status === 'REVOKED') {
        return;
      }
      if (existing.status !== 'PENDING') {
        throw new AppError(
          ErrorCodeEnum.CONFLICT,
          409,
          `Cannot revoke invitation in status '${existing.status}'.`,
        );
      }

      await tx.projectInvite.update({
        where: { id: existing.id },
        data: { status: 'REVOKED' },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'project.invite.revoked',
          targetType: 'project',
          targetId: projectId,
          metadata: { inviteId: existing.id, email: existing.email },
        },
      });
    });
  }

  public async acceptInvite(
    userId: string,
    rawToken: string,
  ): Promise<{ projectId: string; workspaceId: string; role: ProjectRole }> {
    const tokenHash = hashInviteToken(rawToken);
    const now = new Date();

    const invitePrecheck = await this.prisma.projectInvite.findUnique({
      where: { tokenHash },
      select: { id: true, status: true, expiresAt: true },
    });
    if (!invitePrecheck) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Invitation is invalid or not found.');
    }
    if (invitePrecheck.status === 'PENDING' && invitePrecheck.expiresAt < now) {
      await this.prisma.projectInvite.updateMany({
        where: { id: invitePrecheck.id, status: 'PENDING' },
        data: { status: 'EXPIRED' },
      });
      throw new AppError(ErrorCodeEnum.CONFLICT, 409, 'Invitation has expired.');
    }

    return withTransaction(this.prisma, async (tx) => {
      const invite = await tx.projectInvite.findUnique({
        where: { tokenHash },
        include: {
          project: { select: { id: true, workspaceId: true } },
        },
      });
      if (!invite) {
        throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Invitation is invalid or not found.');
      }
      if (invite.status !== 'PENDING') {
        throw new AppError(
          ErrorCodeEnum.CONFLICT,
          409,
          `Invitation is no longer valid (status: ${invite.status}).`,
        );
      }
      if (invite.expiresAt < now) {
        throw new AppError(ErrorCodeEnum.CONFLICT, 409, 'Invitation has expired.');
      }

      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true },
      });
      if (!user) {
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authenticated user not found.');
      }
      if (user.email.trim().toLowerCase() !== invite.email.trim().toLowerCase()) {
        throw new AppError(
          ErrorCodeEnum.FORBIDDEN,
          403,
          'This invitation was issued for a different email address.',
        );
      }

      await tx.workspaceMember.upsert({
        where: {
          workspaceId_userId: {
            workspaceId: invite.project.workspaceId,
            userId: user.id,
          },
        },
        create: {
          workspaceId: invite.project.workspaceId,
          userId: user.id,
          role: 'MEMBER',
        },
        update: {},
      });

      await tx.projectMember.upsert({
        where: {
          projectId_userId: {
            projectId: invite.projectId,
            userId: user.id,
          },
        },
        create: {
          projectId: invite.projectId,
          userId: user.id,
          role: invite.role,
        },
        update: {
          role: invite.role,
        },
      });

      await tx.projectInvite.update({
        where: { id: invite.id },
        data: { status: 'ACCEPTED' },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'project.invite.accepted',
          targetType: 'project',
          targetId: invite.projectId,
          metadata: { inviteId: invite.id, role: invite.role },
        },
      });

      return {
        projectId: invite.projectId,
        workspaceId: invite.project.workspaceId,
        role: invite.role,
      };
    });
  }

  private mapInvite(inv: {
    id: string;
    projectId: string;
    email: string;
    role: ProjectRole;
    status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';
    expiresAt: Date;
    createdAt: Date;
  }): ProjectInviteDTO {
    return {
      id: inv.id,
      projectId: inv.projectId,
      email: inv.email,
      role: (inv.role === 'OWNER' ? 'EDITOR' : inv.role) as ProjectInviteDTO['role'],
      status: inv.status,
      expiresAt: inv.expiresAt.toISOString(),
      createdAt: inv.createdAt.toISOString(),
    };
  }
}
