import type { PrismaClient, Workspace, WorkspaceRole, Plan } from '@texly/db';
import { withTransaction } from '@texly/db';
import type { DbClient } from '../auth/types.js';
import { ErrorCodeEnum, type WorkspaceMemberDTO, type WorkspaceWithRoleDTO } from '@texly/shared';
import { AppError } from '../../http/middleware/error-handler.js';

export interface UserWorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  role: WorkspaceRole;
  isPersonal: boolean;
  plan: Plan;
}

export class WorkspacesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private getClient(tx?: DbClient): DbClient {
    return tx ?? this.prisma;
  }

  async findUserWorkspaces(userId: string, tx?: DbClient): Promise<UserWorkspaceSummary[]> {
    const members = await this.getClient(tx).workspaceMember.findMany({
      where: {
        userId,
        workspace: {
          deletedAt: null,
        },
        OR: [{ role: 'OWNER' }, { workspace: { isPersonal: false } }],
      },
      include: {
        workspace: {
          include: {
            subscription: true,
          },
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

    return members.map((m) => ({
      id: m.workspace.id,
      name: m.workspace.name,
      slug: m.workspace.slug,
      role: m.role,
      isPersonal: m.workspace.isPersonal,
      plan: m.workspace.subscription?.plan ?? ('FREE' as Plan),
    }));
  }

  async findPersonalWorkspace(userId: string, tx?: DbClient): Promise<Workspace | null> {
    const member = await this.getClient(tx).workspaceMember.findFirst({
      where: {
        userId,
        workspace: {
          isPersonal: true,
          deletedAt: null,
        },
      },
      include: {
        workspace: true,
      },
    });

    return member?.workspace ?? null;
  }

  async findWorkspacesWithUsage(userId: string): Promise<WorkspaceWithRoleDTO[]> {
    const members = await this.prisma.workspaceMember.findMany({
      where: {
        userId,
        workspace: {
          deletedAt: null,
        },
        OR: [{ role: 'OWNER' }, { workspace: { isPersonal: false } }],
      },
      include: {
        workspace: {
          include: {
            projects: {
              where: { trashedAt: null },
              select: { storageBytes: true },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

    return members.map((m) => {
      let totalStorageBytes = 0;
      for (const p of m.workspace.projects) {
        totalStorageBytes += Number(p.storageBytes);
      }
      return {
        id: m.workspace.id,
        name: m.workspace.name,
        slug: m.workspace.slug,
        role: m.role as WorkspaceWithRoleDTO['role'],
        isPersonal: m.workspace.isPersonal,
        usage: {
          storageBytes: totalStorageBytes,
          quota: 50 * 1024 * 1024,
        },
      };
    });
  }

  async createWorkspace(
    userId: string,
    input: { name: string; slug?: string },
  ): Promise<WorkspaceWithRoleDTO> {
    const rawSlug =
      input.slug ||
      input.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    let slug = rawSlug || 'workspace';

    // Ensure unique slug
    let attempt = 0;
    while (true) {
      const candidate = attempt === 0 ? slug : `${slug}-${attempt}`;
      const existing = await this.prisma.workspace.findUnique({ where: { slug: candidate } });
      if (!existing) {
        slug = candidate;
        break;
      }
      attempt++;
    }

    return this.prisma.$transaction(async (tx) => {
      const workspace = await tx.workspace.create({
        data: {
          name: input.name.trim(),
          slug,
          isPersonal: false,
        },
      });

      await tx.workspaceMember.create({
        data: {
          workspaceId: workspace.id,
          userId,
          role: 'OWNER',
        },
      });

      await tx.subscription.create({
        data: {
          workspaceId: workspace.id,
          plan: 'FREE',
          status: 'ACTIVE',
        },
      });

      return {
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
        role: 'OWNER',
        isPersonal: false,
        usage: {
          storageBytes: 0,
          quota: 50 * 1024 * 1024,
        },
      };
    });
  }

  async deleteWorkspace(
    userId: string,
    workspaceId: string,
  ): Promise<'deleted' | 'not_found' | 'forbidden' | 'personal'> {
    const workspace = await this.prisma.workspace.findFirst({
      where: { id: workspaceId, deletedAt: null },
      include: {
        members: {
          where: { userId },
          select: { role: true },
        },
      },
    });

    if (!workspace || workspace.members.length === 0) {
      return 'not_found';
    }

    if (workspace.members[0]?.role !== 'OWNER') {
      return 'forbidden';
    }

    if (workspace.isPersonal) {
      return 'personal';
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.project.updateMany({
        where: { workspaceId, trashedAt: null },
        data: { trashedAt: now },
      });

      await tx.workspace.update({
        where: { id: workspaceId },
        data: { deletedAt: now },
      });
    });

    return 'deleted';
  }

  async listMembers(workspaceId: string, userId: string): Promise<WorkspaceMemberDTO[]> {
    const membership = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
      select: { role: true },
    });
    if (!membership) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Workspace not found.');
    }

    const members = await this.prisma.workspaceMember.findMany({
      where: { workspaceId },
      include: {
        user: { select: { id: true, name: true, email: true, emailVerifiedAt: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    return members.map((m) => ({
      id: `${m.workspaceId}:${m.userId}`,
      workspaceId: m.workspaceId,
      userId: m.userId,
      role: m.role,
      joinedAt: m.createdAt.toISOString(),
      user: {
        id: m.user.id,
        name: m.user.name,
        email: m.user.email,
        emailVerified: Boolean(m.user.emailVerifiedAt),
      },
    }));
  }

  async updateMemberRole(
    workspaceId: string,
    actorId: string,
    targetUserId: string,
    role: WorkspaceRole,
  ): Promise<WorkspaceMemberDTO> {
    return withTransaction(this.prisma, async (tx) => {
      const actor = await tx.workspaceMember.findUnique({
        where: { workspaceId_userId: { workspaceId, userId: actorId } },
        select: { role: true },
      });
      if (!actor) {
        throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Workspace not found.');
      }
      if (actor.role !== 'OWNER' && actor.role !== 'ADMIN') {
        throw new AppError(
          ErrorCodeEnum.FORBIDDEN,
          403,
          'Only workspace owners and admins can change member roles.',
        );
      }

      const target = await tx.workspaceMember.findUnique({
        where: { workspaceId_userId: { workspaceId, userId: targetUserId } },
        include: { user: { select: { id: true, name: true, email: true, emailVerifiedAt: true } } },
      });
      if (!target) {
        throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Workspace member not found.');
      }

      if (actor.role === 'ADMIN' && (target.role === 'OWNER' || role === 'OWNER')) {
        throw new AppError(
          ErrorCodeEnum.FORBIDDEN,
          403,
          'Only workspace owners can modify owner roles.',
        );
      }

      if (target.role === 'OWNER' && role !== 'OWNER') {
        const ownerCount = await tx.workspaceMember.count({
          where: { workspaceId, role: 'OWNER' },
        });
        if (ownerCount <= 1) {
          throw new AppError(
            ErrorCodeEnum.CONFLICT,
            409,
            'Cannot demote the last workspace owner.',
          );
        }
      }

      const updated = await tx.workspaceMember.update({
        where: { workspaceId_userId: { workspaceId, userId: targetUserId } },
        data: { role },
        include: { user: { select: { id: true, name: true, email: true, emailVerifiedAt: true } } },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'workspace.member.role_updated',
          targetType: 'workspace',
          targetId: workspaceId,
          metadata: { targetUserId, previousRole: target.role, newRole: role },
        },
      });

      return {
        id: `${updated.workspaceId}:${updated.userId}`,
        workspaceId: updated.workspaceId,
        userId: updated.userId,
        role: updated.role,
        joinedAt: updated.createdAt.toISOString(),
        user: {
          id: updated.user.id,
          name: updated.user.name,
          email: updated.user.email,
          emailVerified: Boolean(updated.user.emailVerifiedAt),
        },
      };
    });
  }

  async removeMember(
    workspaceId: string,
    actorId: string,
    targetUserId: string,
  ): Promise<string[]> {
    return withTransaction(this.prisma, async (tx) => {
      const actor = await tx.workspaceMember.findUnique({
        where: { workspaceId_userId: { workspaceId, userId: actorId } },
        select: { role: true },
      });
      if (!actor) {
        throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Workspace not found.');
      }
      if (actor.role !== 'OWNER' && actor.role !== 'ADMIN' && actorId !== targetUserId) {
        throw new AppError(
          ErrorCodeEnum.FORBIDDEN,
          403,
          'Only workspace owners and admins can remove members.',
        );
      }

      const target = await tx.workspaceMember.findUnique({
        where: { workspaceId_userId: { workspaceId, userId: targetUserId } },
        select: { role: true },
      });
      if (!target) {
        throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Workspace member not found.');
      }

      if (actor.role === 'ADMIN' && target.role === 'OWNER') {
        throw new AppError(ErrorCodeEnum.FORBIDDEN, 403, 'Admins cannot remove workspace owners.');
      }

      if (target.role === 'OWNER') {
        const ownerCount = await tx.workspaceMember.count({
          where: { workspaceId, role: 'OWNER' },
        });
        if (ownerCount <= 1) {
          throw new AppError(
            ErrorCodeEnum.CONFLICT,
            409,
            'Cannot remove the last workspace owner.',
          );
        }
      }

      await tx.workspaceMember.delete({
        where: { workspaceId_userId: { workspaceId, userId: targetUserId } },
      });

      // Also remove project memberships within this workspace so revoked users lose project access immediately
      const workspaceProjects = await tx.project.findMany({
        where: { workspaceId },
        select: { id: true },
      });
      const projectIds = workspaceProjects.map((p) => p.id);
      if (projectIds.length > 0) {
        await tx.projectMember.deleteMany({
          where: { projectId: { in: projectIds }, userId: targetUserId },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'workspace.member.removed',
          targetType: 'workspace',
          targetId: workspaceId,
          metadata: { targetUserId, previousRole: target.role },
        },
      });

      return projectIds;
    });
  }
}
