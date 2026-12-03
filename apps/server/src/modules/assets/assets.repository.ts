import crypto from 'node:crypto';
import type { PrismaClient } from '@texly/db';
import type { ProjectFileDTO, UploadedAssetDTO } from '@texly/shared';
import { ErrorCodeEnum } from '@texly/shared';
import { AppError } from '../../http/middleware/error-handler.js';
import { validateFileName, validateMaterializedPath } from '../files/path-validator.js';

export interface AssetProjectAccess {
  hasAccess: boolean;
  isEditor: boolean;
  workspaceId: string | null;
}

export interface PendingAssetRecord {
  id: string;
  projectId: string;
  fileId: string;
  objectKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  status: 'PENDING' | 'READY' | 'FAILED' | 'DELETING' | 'DELETED';
  filePath: string;
}

export class AssetsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  public async getProjectAccess(projectId: string, userId: string): Promise<AssetProjectAccess> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: {
        workspace: {
          include: {
            members: {
              where: { userId },
            },
          },
        },
        members: {
          where: { userId },
        },
      },
    });

    if (!project || project.trashedAt !== null) {
      return { hasAccess: false, isEditor: false, workspaceId: null };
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
    };
  }

  public async createPendingAsset(params: {
    projectId: string;
    workspaceId: string;
    parentId: string | null;
    name: string;
    mimeType: string;
    sizeBytes: number;
    userId: string;
    buildObjectKey: (workspaceId: string, projectId: string, assetId: string) => string;
  }): Promise<{ file: ProjectFileDTO; assetId: string; objectKey: string }> {
    const { projectId, workspaceId, parentId, name, mimeType, sizeBytes, userId, buildObjectKey } =
      params;

    validateFileName(name, 'FOLDER');

    return this.prisma.$transaction(async (tx) => {
      let parentPath: string | null = null;
      if (parentId) {
        const parent = await tx.projectFile.findFirst({
          where: { id: parentId, projectId, deletedAt: null },
        });
        if (!parent) {
          throw new AppError(ErrorCodeEnum.PARENT_NOT_FOUND, 404, 'Parent directory not found.');
        }
        if (parent.nodeType !== 'FOLDER') {
          throw new AppError(
            ErrorCodeEnum.INVALID_NAME,
            422,
            'Parent node is a file, not a directory.',
          );
        }
        parentPath = parent.path;
      }

      const path = parentPath ? `${parentPath}/${name}` : name;
      validateMaterializedPath(path);

      const existing = await tx.projectFile.findFirst({
        where: { projectId, path, deletedAt: null },
      });
      if (existing) {
        throw new AppError(
          ErrorCodeEnum.CONFLICT,
          409,
          `A file or folder already exists at "${path}".`,
        );
      }

      const count = await tx.projectFile.count({
        where: { projectId, deletedAt: null },
      });
      if (count >= 2000) {
        throw new AppError(
          ErrorCodeEnum.FILE_LIMIT_REACHED,
          409,
          'Project file limit (2,000 files) reached.',
        );
      }

      const assetId = crypto.randomUUID();
      const objectKey = buildObjectKey(workspaceId, projectId, assetId);

      const projectFile = await tx.projectFile.create({
        data: {
          projectId,
          parentId,
          name,
          path,
          nodeType: 'FILE',
          kind: 'BINARY',
          mimeType,
          sizeBytes: BigInt(sizeBytes),
          createdById: userId,
        },
      });

      await tx.uploadedAsset.create({
        data: {
          id: assetId,
          projectId,
          fileId: projectFile.id,
          uploadedById: userId,
          status: 'PENDING',
          objectKey,
          originalName: name,
          mimeType,
          sizeBytes: BigInt(sizeBytes),
        },
      });

      return {
        assetId,
        objectKey,
        file: {
          id: projectFile.id,
          parentId: projectFile.parentId,
          name: projectFile.name,
          path: projectFile.path,
          nodeType: projectFile.nodeType,
          kind: projectFile.kind,
          sizeBytes: Number(projectFile.sizeBytes),
          mimeType: projectFile.mimeType,
          assetId,
          updatedAt: projectFile.updatedAt.toISOString(),
        },
      };
    });
  }

  public async findAssetById(
    projectId: string,
    assetId: string,
  ): Promise<PendingAssetRecord | null> {
    const asset = await this.prisma.uploadedAsset.findFirst({
      where: {
        id: assetId,
        projectId,
        deletedAt: null,
        file: { deletedAt: null },
      },
      include: {
        file: {
          select: { path: true },
        },
      },
    });

    if (!asset) {
      return null;
    }

    return {
      id: asset.id,
      projectId: asset.projectId,
      fileId: asset.fileId,
      objectKey: asset.objectKey,
      originalName: asset.originalName,
      mimeType: asset.mimeType,
      sizeBytes: Number(asset.sizeBytes),
      status: asset.status,
      filePath: asset.file.path,
    };
  }

  public async markAssetReady(params: {
    projectId: string;
    assetId: string;
    sizeBytes: number;
    sha256: string;
  }): Promise<{ asset: UploadedAssetDTO; file: ProjectFileDTO }> {
    const { projectId, assetId, sizeBytes, sha256 } = params;

    return this.prisma.$transaction(async (tx) => {
      const updatedAsset = await tx.uploadedAsset.update({
        where: { id: assetId },
        data: {
          status: 'READY',
          sizeBytes: BigInt(sizeBytes),
          sha256,
          readyAt: new Date(),
        },
      });

      const updatedFile = await tx.projectFile.update({
        where: { id: updatedAsset.fileId },
        data: {
          sizeBytes: BigInt(sizeBytes),
        },
      });

      await tx.project.update({
        where: { id: projectId },
        data: {
          storageBytes: {
            increment: BigInt(sizeBytes),
          },
        },
      });

      return {
        asset: {
          id: updatedAsset.id,
          projectId: updatedAsset.projectId,
          key: updatedAsset.objectKey,
          sizeBytes: Number(updatedAsset.sizeBytes),
          mimeType: updatedAsset.mimeType,
          sha256,
          status: 'READY' as const,
          createdAt: updatedAsset.createdAt.toISOString(),
        },
        file: {
          id: updatedFile.id,
          parentId: updatedFile.parentId,
          name: updatedFile.name,
          path: updatedFile.path,
          nodeType: updatedFile.nodeType,
          kind: updatedFile.kind,
          sizeBytes: Number(updatedFile.sizeBytes),
          mimeType: updatedFile.mimeType,
          assetId: updatedAsset.id,
          updatedAt: updatedFile.updatedAt.toISOString(),
        },
      };
    });
  }

  public async deleteAssetAndFile(projectId: string, assetId: string): Promise<string | null> {
    const asset = await this.prisma.uploadedAsset.findFirst({
      where: { id: assetId, projectId, deletedAt: null },
      select: { id: true, fileId: true, objectKey: true, status: true, sizeBytes: true },
    });
    if (!asset) {
      return null;
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.uploadedAsset.update({
        where: { id: asset.id },
        data: { deletedAt: now },
      });
      await tx.projectFile.update({
        where: { id: asset.fileId },
        data: { deletedAt: now },
      });
      if (asset.status === 'READY' && asset.sizeBytes > BigInt(0)) {
        await tx.project.update({
          where: { id: projectId },
          data: {
            storageBytes: {
              decrement: asset.sizeBytes,
            },
          },
        });
      }
    });

    return asset.objectKey;
  }
}
