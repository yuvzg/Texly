import type {
  PrismaClient,
  AIConversation,
  AIMessage,
  AIProposal,
  ProposalStatus,
  ProjectRole,
  WorkspaceRole,
  Prisma,
} from '@texly/db';
import { withTransaction } from '@texly/db';
import { AppError } from '../../http/middleware/error-handler.js';
import { ErrorCodeEnum } from '@texly/shared';

export interface AIProjectAccess {
  hasAccess: boolean;
  isEditor: boolean;
  workspaceId: string;
  projectRole: ProjectRole | null;
  workspaceRole: WorkspaceRole | null;
}

export const ACTIVE_PROPOSAL_STATUSES: readonly ProposalStatus[] = [
  'QUEUED',
  'GENERATING',
  'PENDING',
];

export const TERMINAL_PROPOSAL_STATUSES: ReadonlySet<ProposalStatus> = new Set([
  'ACCEPTED',
  'REJECTED',
  'STALE',
  'SUPERSEDED',
  'FAILED',
  'CANCELLED',
  'EXPIRED',
]);

export class AIRepository {
  constructor(private readonly prisma: PrismaClient) {}

  public async getProjectAccess(projectId: string, userId: string): Promise<AIProjectAccess> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: {
        workspace: {
          include: {
            members: { where: { userId } },
          },
        },
        members: { where: { userId } },
      },
    });

    if (!project || project.trashedAt !== null) {
      return {
        hasAccess: false,
        isEditor: false,
        workspaceId: '',
        projectRole: null,
        workspaceRole: null,
      };
    }

    const isCreator = project.createdById === userId;
    const projectMember = project.members[0];
    const workspaceMember = project.workspace.members[0];

    const isOwnerOrAdmin =
      isCreator ||
      projectMember?.role === 'OWNER' ||
      workspaceMember?.role === 'OWNER' ||
      workspaceMember?.role === 'ADMIN';

    const isEditor = isOwnerOrAdmin || projectMember?.role === 'EDITOR';
    const hasAccess =
      isEditor || projectMember?.role === 'VIEWER' || workspaceMember?.role === 'MEMBER';

    return {
      hasAccess,
      isEditor,
      workspaceId: project.workspaceId,
      projectRole: projectMember?.role ?? null,
      workspaceRole: workspaceMember?.role ?? null,
    };
  }

  public async createConversation(
    projectId: string,
    userId: string,
    title?: string | null,
  ): Promise<AIConversation> {
    return this.prisma.aIConversation.create({
      data: {
        projectId,
        userId,
        title: title ?? null,
      },
    });
  }

  public async findConversationById(conversationId: string): Promise<AIConversation | null> {
    return this.prisma.aIConversation.findUnique({
      where: { id: conversationId },
    });
  }

  public async listConversations(
    projectId: string,
    userId: string,
    limit = 20,
  ): Promise<AIConversation[]> {
    return this.prisma.aIConversation.findMany({
      where: { projectId, userId, archivedAt: null },
      orderBy: { updatedAt: 'desc' },
      take: limit,
    });
  }

  public async findOrCreateDefaultConversation(
    projectId: string,
    userId: string,
  ): Promise<AIConversation> {
    const existing = await this.prisma.aIConversation.findFirst({
      where: { projectId, userId, archivedAt: null },
      orderBy: { updatedAt: 'desc' },
    });
    if (existing) return existing;
    return this.createConversation(projectId, userId, 'Workspace Assistant');
  }

  public async countUserRequestsSince(userId: string, since: Date): Promise<number> {
    return this.prisma.lLMUsageEvent.count({
      where: { userId, createdAt: { gte: since } },
    });
  }

  public async sumWorkspaceCostSince(workspaceId: string, since: Date): Promise<bigint> {
    const agg = await this.prisma.lLMUsageEvent.aggregate({
      where: { workspaceId, createdAt: { gte: since } },
      _sum: { costMicros: true },
    });
    return agg._sum.costMicros ?? 0n;
  }

  public async createProposalRequest(params: {
    conversationId: string;
    documentId: string;
    userContent: string;
    mode: string;
    provider: string;
    model: string;
    promptVersion: string;
    baseRevision: number;
    baseContentHash: string;
    scope: Prisma.InputJsonValue;
    contextManifest: Prisma.InputJsonValue;
    supersede: boolean;
    expiresAt: Date;
  }): Promise<{ message: AIMessage; proposal: AIProposal }> {
    try {
      return await withTransaction(this.prisma, async (tx) => {
        if (params.supersede) {
          await tx.aIProposal.updateMany({
            where: {
              documentId: params.documentId,
              status: { in: ['QUEUED', 'PENDING'] },
            },
            data: { status: 'SUPERSEDED', resolvedAt: new Date() },
          });
        }

        const active = await tx.aIProposal.findFirst({
          where: {
            documentId: params.documentId,
            status: { in: [...ACTIVE_PROPOSAL_STATUSES] },
          },
        });

        if (active) {
          throw new AppError(
            ErrorCodeEnum.CONFLICT,
            409,
            'An active AI proposal is already queued, generating, or pending for this document.',
            { activeProposalId: active.id, activeStatus: active.status },
          );
        }

        const message = await tx.aIMessage.create({
          data: {
            conversationId: params.conversationId,
            role: 'USER',
            content: params.userContent,
            mode: params.mode,
            provider: params.provider,
            model: params.model,
          },
        });

        const proposal = await tx.aIProposal.create({
          data: {
            conversationId: params.conversationId,
            requestMessageId: message.id,
            documentId: params.documentId,
            status: 'QUEUED',
            baseRevision: params.baseRevision,
            baseContentHash: params.baseContentHash,
            provider: params.provider,
            model: params.model,
            promptVersion: params.promptVersion,
            scope: params.scope,
            contextManifest: params.contextManifest,
            expiresAt: params.expiresAt,
          },
        });

        await tx.aIConversation.update({
          where: { id: params.conversationId },
          data: { updatedAt: new Date() },
        });

        return { message, proposal };
      });
    } catch (err: unknown) {
      if (err instanceof AppError) throw err;
      const code = (err as { code?: string })?.code;
      if (code === 'P2002') {
        throw new AppError(
          ErrorCodeEnum.CONFLICT,
          409,
          'An active AI proposal already exists for this document.',
        );
      }
      throw err;
    }
  }

  public async findProposalWithContext(proposalId: string) {
    return this.prisma.aIProposal.findUnique({
      where: { id: proposalId },
      include: {
        conversation: true,
        requestMessage: true,
        document: {
          include: {
            file: true,
            project: {
              select: { id: true, workspaceId: true, engine: true },
            },
          },
        },
      },
    });
  }

  public async listProposalsForDocument(params: {
    documentId: string;
    limit: number;
    cursor?: string | undefined;
  }): Promise<AIProposal[]> {
    return this.prisma.aIProposal.findMany({
      where: { documentId: params.documentId },
      orderBy: { createdAt: 'desc' },
      take: params.limit,
      ...(params.cursor
        ? {
            skip: 1,
            cursor: { id: params.cursor },
          }
        : {}),
    });
  }

  public async listConversationHistory(conversationId: string, limit = 12): Promise<AIMessage[]> {
    return this.prisma.aIMessage.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  public async markGenerating(proposalId: string): Promise<boolean> {
    const res = await this.prisma.aIProposal.updateMany({
      where: { id: proposalId, status: 'QUEUED' },
      data: { status: 'GENERATING' },
    });
    return res.count > 0;
  }

  public async completeProposalGeneration(params: {
    proposalId: string;
    conversationId: string;
    provider: string;
    model: string;
    status: 'PENDING' | 'STALE';
    editOps: Prisma.InputJsonValue;
    proposedContent: string;
    proposedContentHash: string;
    summary: string;
    diffStats: Prisma.InputJsonValue;
    validation: Prisma.InputJsonValue;
    tokensIn: number;
    tokensOut: number;
    costMicros: bigint;
    latencyMs: number;
  }): Promise<boolean> {
    return withTransaction(this.prisma, async (tx) => {
      const existing = await tx.aIProposal.findUnique({
        where: { id: params.proposalId },
        select: { status: true },
      });
      if (!existing || TERMINAL_PROPOSAL_STATUSES.has(existing.status)) {
        return false;
      }

      const assistantMessage = await tx.aIMessage.create({
        data: {
          conversationId: params.conversationId,
          role: 'ASSISTANT',
          content: params.summary,
          mode: 'edit',
          provider: params.provider,
          model: params.model,
        },
      });

      await tx.aIProposal.update({
        where: { id: params.proposalId },
        data: {
          status: params.status,
          responseMessageId: assistantMessage.id,
          editOps: params.editOps,
          proposedContent: params.proposedContent,
          proposedContentHash: params.proposedContentHash,
          summary: params.summary,
          diffStats: params.diffStats,
          validation: params.validation,
          tokensIn: params.tokensIn,
          tokensOut: params.tokensOut,
          costMicros: params.costMicros,
          latencyMs: params.latencyMs,
        },
      });

      return true;
    });
  }

  public async failProposal(params: {
    proposalId: string;
    errorCode: string;
    errorMessage: string;
    validation?: Prisma.InputJsonValue | undefined;
    latencyMs?: number | undefined;
  }): Promise<boolean> {
    const res = await this.prisma.aIProposal.updateMany({
      where: {
        id: params.proposalId,
        status: { in: ['QUEUED', 'GENERATING'] },
      },
      data: {
        status: 'FAILED',
        errorCode: params.errorCode.slice(0, 60),
        errorMessage: params.errorMessage.slice(0, 1000),
        ...(params.validation !== undefined ? { validation: params.validation } : {}),
        ...(params.latencyMs !== undefined ? { latencyMs: params.latencyMs } : {}),
        resolvedAt: new Date(),
      },
    });
    return res.count > 0;
  }

  public async cancelProposal(proposalId: string, userId: string): Promise<boolean> {
    const res = await this.prisma.aIProposal.updateMany({
      where: {
        id: proposalId,
        status: { in: ['QUEUED', 'GENERATING', 'PENDING'] },
      },
      data: {
        status: 'CANCELLED',
        resolvedById: userId,
        resolvedAt: new Date(),
      },
    });
    return res.count > 0;
  }

  public async expireStalePendingProposals(now = new Date()): Promise<number> {
    const res = await this.prisma.aIProposal.updateMany({
      where: {
        status: 'PENDING',
        expiresAt: { lt: now },
      },
      data: {
        status: 'EXPIRED',
        resolvedAt: now,
      },
    });
    return res.count;
  }

  public async recoverAbandonedGeneratingProposals(cutoff: Date): Promise<AIProposal[]> {
    const abandoned = await this.prisma.aIProposal.findMany({
      where: {
        status: 'GENERATING',
        updatedAt: { lt: cutoff },
      },
    });
    if (abandoned.length === 0) return [];

    const now = new Date();
    await this.prisma.aIProposal.updateMany({
      where: {
        id: { in: abandoned.map((a) => a.id) },
        status: 'GENERATING',
      },
      data: {
        status: 'FAILED',
        errorCode: 'ABANDONED_GENERATING_JOB',
        errorMessage: 'AI proposal generation timed out or worker restarted.',
        resolvedAt: now,
      },
    });

    return abandoned;
  }

  public async acceptProposalAtomically(params: {
    proposalId: string;
    userId: string;
    expectedBaseRevision: number;
    recomputeProposedContent: (args: {
      baseContent: string;
      editOps: unknown;
      scope: unknown;
      engine: 'pdflatex' | 'xelatex' | 'lualatex';
    }) => { proposedContent: string; contentHash: string };
  }): Promise<{
    documentId: string;
    projectId: string;
    revision: number;
    contentHash: string;
    updatedAt: string;
  }> {
    return withTransaction(this.prisma, async (tx) => {
      // 1. Lock the proposal row
      const proposal = await tx.aIProposal.findUnique({
        where: { id: params.proposalId },
        include: {
          document: {
            include: {
              project: { select: { id: true, engine: true } },
            },
          },
        },
      });

      if (!proposal) {
        throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'AI proposal not found.');
      }

      if (proposal.status !== 'PENDING') {
        throw new AppError(
          ErrorCodeEnum.CONFLICT,
          409,
          `Proposal cannot be accepted in status '${proposal.status}'.`,
          { status: proposal.status },
        );
      }

      const now = new Date();
      if (proposal.expiresAt && proposal.expiresAt < now) {
        await this.prisma.aIProposal.updateMany({
          where: { id: proposal.id, status: 'PENDING' },
          data: { status: 'EXPIRED', resolvedAt: now },
        });
        throw new AppError(ErrorCodeEnum.CONFLICT, 409, 'AI proposal has expired.');
      }

      if (params.expectedBaseRevision !== proposal.baseRevision) {
        throw new AppError(
          ErrorCodeEnum.REVISION_CONFLICT,
          409,
          'Expected base revision does not match proposal base revision.',
          {
            expectedBaseRevision: params.expectedBaseRevision,
            proposalBaseRevision: proposal.baseRevision,
          },
        );
      }

      // 2. Lock authoritative document row FOR UPDATE
      const lockedRows = await tx.$queryRaw<
        Array<{
          id: string;
          file_id: string;
          content: string;
          content_hash: string;
          revision: number;
        }>
      >`SELECT id, file_id, content, content_hash, revision
        FROM documents
        WHERE id = ${proposal.documentId}
        FOR UPDATE`;

      const lockedDoc = lockedRows[0];
      if (!lockedDoc) {
        throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Target document not found.');
      }

      // 3. Verify revision & hash integrity
      if (
        lockedDoc.revision !== proposal.baseRevision ||
        lockedDoc.content_hash !== proposal.baseContentHash
      ) {
        await tx.aIProposal.update({
          where: { id: proposal.id },
          data: { status: 'STALE', resolvedAt: now },
        });
        throw new AppError(
          ErrorCodeEnum.REVISION_CONFLICT,
          409,
          'Document was modified after this proposal was generated. Proposal marked STALE.',
          {
            serverRevision: lockedDoc.revision,
            proposalBaseRevision: proposal.baseRevision,
          },
        );
      }

      // 4. Revalidate stored edit operations and recompute proposed content deterministically
      const engineName = proposal.document.project.engine.toLowerCase() as
        'pdflatex' | 'xelatex' | 'lualatex';
      const { proposedContent, contentHash } = params.recomputeProposedContent({
        baseContent: lockedDoc.content,
        editOps: proposal.editOps,
        scope: proposal.scope,
        engine: engineName,
      });

      const newRevision = lockedDoc.revision + 1;
      const sizeBytes = Buffer.byteLength(proposedContent, 'utf8');

      // 5. Atomically update document, file metadata, project timestamp, version snapshot, and proposal
      await tx.document.update({
        where: { id: lockedDoc.id },
        data: {
          content: proposedContent,
          contentHash,
          revision: newRevision,
          sizeBytes,
          updatedById: params.userId,
          updatedAt: now,
        },
      });

      await tx.projectFile.update({
        where: { id: lockedDoc.file_id },
        data: { sizeBytes, updatedAt: now },
      });

      await tx.project.update({
        where: { id: proposal.document.project.id },
        data: { updatedAt: now },
      });

      await tx.documentVersion.create({
        data: {
          documentId: lockedDoc.id,
          revision: newRevision,
          content: proposedContent,
          contentHash,
          sizeBytes,
          source: 'AI_ACCEPT',
          proposalId: proposal.id,
          createdById: params.userId,
          createdAt: now,
        },
      });

      await tx.aIProposal.update({
        where: { id: proposal.id },
        data: {
          status: 'ACCEPTED',
          resolvedById: params.userId,
          resolvedAt: now,
          resultRevision: newRevision,
        },
      });

      return {
        documentId: lockedDoc.id,
        projectId: proposal.document.project.id,
        revision: newRevision,
        contentHash,
        updatedAt: now.toISOString(),
      };
    });
  }

  public async rejectProposal(
    proposalId: string,
    userId: string,
  ): Promise<'rejected' | 'already_rejected' | 'conflict' | 'not_found'> {
    return withTransaction(this.prisma, async (tx) => {
      const proposal = await tx.aIProposal.findUnique({
        where: { id: proposalId },
        select: { id: true, status: true },
      });

      if (!proposal) return 'not_found';
      if (proposal.status === 'REJECTED') return 'already_rejected';
      if (proposal.status !== 'PENDING') return 'conflict';

      await tx.aIProposal.update({
        where: { id: proposalId },
        data: {
          status: 'REJECTED',
          resolvedById: userId,
          resolvedAt: new Date(),
        },
      });

      return 'rejected';
    });
  }

  public async recordUsageEvent(params: {
    workspaceId: string;
    userId: string;
    proposalId: string;
    provider: string;
    model: string;
    tokensIn: number;
    tokensOut: number;
    costMicros: bigint;
    latencyMs: number;
    success: boolean;
  }): Promise<void> {
    await this.prisma.lLMUsageEvent.create({
      data: {
        workspaceId: params.workspaceId,
        userId: params.userId,
        proposalId: params.proposalId,
        provider: params.provider,
        model: params.model,
        tokensIn: params.tokensIn,
        tokensOut: params.tokensOut,
        costMicros: params.costMicros,
        latencyMs: params.latencyMs,
        success: params.success,
      },
    });
  }
}
