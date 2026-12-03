import crypto from 'node:crypto';
import path from 'node:path';
import type {
  ProjectFileDTO,
  UploadAssetInitRequest,
  UploadAssetInitResponseData,
  UploadedAssetDTO,
} from '@texly/shared';
import { ErrorCodeEnum } from '@texly/shared';
import { AppError } from '../../http/middleware/error-handler.js';
import type { StorageService } from '../../infrastructure/storage/storage.interface.js';
import type { RealtimeEmitter } from '../../realtime/realtime-emitter.js';
import { ALLOWED_BINARY_EXTENSIONS } from '../files/path-validator.js';
import type { AssetsRepository } from './assets.repository.js';

export const MAX_ASSET_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MiB

const EXTENSION_MIME_MAP: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.eps': 'application/postscript',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
};

export class AssetsService {
  constructor(
    private readonly assetsRepository: AssetsRepository,
    private readonly storage: StorageService,
    private readonly realtimeEmitter?: RealtimeEmitter | undefined,
  ) {}

  private resolveAndValidateMime(fileName: string, declaredType?: string): string {
    const ext = path.extname(fileName).toLowerCase();
    if (!ALLOWED_BINARY_EXTENSIONS.has(ext)) {
      throw new AppError(
        ErrorCodeEnum.INVALID_NAME,
        422,
        `Unsupported asset file extension "${ext || '(none)'}". Allowed: ${Array.from(ALLOWED_BINARY_EXTENSIONS).join(', ')}.`,
      );
    }

    const expectedMime = EXTENSION_MIME_MAP[ext] ?? 'application/octet-stream';
    if (declaredType && declaredType.trim() !== '') {
      const normalized = declaredType.split(';')[0]?.trim().toLowerCase();
      if (normalized && normalized !== 'application/octet-stream') {
        return normalized;
      }
    }
    return expectedMime;
  }

  public async initUpload(
    projectId: string,
    userId: string,
    input: UploadAssetInitRequest,
  ): Promise<UploadAssetInitResponseData> {
    const access = await this.assetsRepository.getProjectAccess(projectId, userId);
    if (!access.hasAccess || !access.workspaceId) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Project not found.');
    }
    if (!access.isEditor) {
      throw new AppError(
        ErrorCodeEnum.FORBIDDEN,
        403,
        'Only project editors and owners can upload assets.',
      );
    }

    if (input.sizeBytes <= 0 || input.sizeBytes > MAX_ASSET_UPLOAD_BYTES) {
      throw new AppError(
        ErrorCodeEnum.PAYLOAD_TOO_LARGE,
        413,
        `Asset size must be between 1 byte and ${MAX_ASSET_UPLOAD_BYTES} bytes (15 MiB).`,
      );
    }

    const mimeType = this.resolveAndValidateMime(input.name, input.declaredType);
    const { assetId, file, objectKey } = await this.assetsRepository.createPendingAsset({
      projectId,
      workspaceId: access.workspaceId,
      parentId: input.parentId,
      name: input.name,
      mimeType,
      sizeBytes: input.sizeBytes,
      userId,
      buildObjectKey: (ws, p, a) => this.storage.buildKey.asset(ws, p, a),
    });

    const presigned = await this.storage.presignPut(objectKey, {
      contentType: mimeType,
      maxBytes: MAX_ASSET_UPLOAD_BYTES,
      ttlSeconds: 600,
    });

    return {
      assetId,
      fileId: file.id,
      upload: {
        method: 'PUT',
        url: presigned.url,
        ...(presigned.headers ? { headers: presigned.headers } : {}),
        expiresAt: new Date(Date.now() + 600 * 1000).toISOString(),
      },
    };
  }

  public async uploadAssetContent(
    projectId: string,
    assetId: string,
    userId: string,
    buffer: Buffer,
    contentType?: string,
  ): Promise<{ asset: UploadedAssetDTO; file: ProjectFileDTO }> {
    const access = await this.assetsRepository.getProjectAccess(projectId, userId);
    if (!access.hasAccess) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Project not found.');
    }
    if (!access.isEditor) {
      throw new AppError(
        ErrorCodeEnum.FORBIDDEN,
        403,
        'Only project editors and owners can upload assets.',
      );
    }

    if (!buffer || buffer.length === 0) {
      throw new AppError(ErrorCodeEnum.VALIDATION_FAILED, 422, 'Uploaded file body is empty.');
    }
    if (buffer.length > MAX_ASSET_UPLOAD_BYTES) {
      throw new AppError(
        ErrorCodeEnum.PAYLOAD_TOO_LARGE,
        413,
        `Asset exceeds ${MAX_ASSET_UPLOAD_BYTES} bytes limit.`,
      );
    }

    const record = await this.assetsRepository.findAssetById(projectId, assetId);
    if (!record) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Asset upload session not found.');
    }
    if (record.status !== 'PENDING') {
      throw new AppError(ErrorCodeEnum.CONFLICT, 409, 'Asset upload has already completed.');
    }

    const mime = contentType?.split(';')[0]?.trim() || record.mimeType;
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

    await this.storage.putObject(record.objectKey, buffer, mime);
    const result = await this.assetsRepository.markAssetReady({
      projectId,
      assetId,
      sizeBytes: buffer.length,
      sha256,
    });

    if (this.realtimeEmitter) {
      void this.realtimeEmitter.emitFileTreeChanged({
        projectId,
        op: 'create',
        fileId: result.file.id,
        path: result.file.path,
        timestamp: new Date().toISOString(),
      });
    }

    return result;
  }

  public async completeUpload(
    projectId: string,
    assetId: string,
    userId: string,
    sha256Override?: string,
  ): Promise<{ asset: UploadedAssetDTO; file: ProjectFileDTO }> {
    const access = await this.assetsRepository.getProjectAccess(projectId, userId);
    if (!access.hasAccess) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Project not found.');
    }
    if (!access.isEditor) {
      throw new AppError(
        ErrorCodeEnum.FORBIDDEN,
        403,
        'Only project editors and owners can complete asset uploads.',
      );
    }

    const record = await this.assetsRepository.findAssetById(projectId, assetId);
    if (!record) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Asset upload session not found.');
    }

    const head = await this.storage.head(record.objectKey);
    if (!head) {
      throw new AppError(
        ErrorCodeEnum.VALIDATION_FAILED,
        422,
        'Uploaded object was not found in storage.',
      );
    }

    const sha256 =
      sha256Override ??
      crypto
        .createHash('sha256')
        .update(await this.storage.getObject(record.objectKey))
        .digest('hex');

    const result = await this.assetsRepository.markAssetReady({
      projectId,
      assetId,
      sizeBytes: head.sizeBytes,
      sha256,
    });

    if (this.realtimeEmitter) {
      void this.realtimeEmitter.emitFileTreeChanged({
        projectId,
        op: 'create',
        fileId: result.file.id,
        path: result.file.path,
        timestamp: new Date().toISOString(),
      });
    }

    return result;
  }

  public async getAssetContent(
    projectId: string,
    assetId: string,
    userId: string,
  ): Promise<{ buffer: Buffer; mimeType: string; fileName: string }> {
    const access = await this.assetsRepository.getProjectAccess(projectId, userId);
    if (!access.hasAccess) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Project not found.');
    }

    const record = await this.assetsRepository.findAssetById(projectId, assetId);
    if (!record || record.status !== 'READY') {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Asset not found.');
    }

    const buffer = await this.storage.getObject(record.objectKey);
    return {
      buffer,
      mimeType: record.mimeType,
      fileName: record.originalName,
    };
  }

  public async cancelUpload(projectId: string, assetId: string, userId: string): Promise<void> {
    const access = await this.assetsRepository.getProjectAccess(projectId, userId);
    if (!access.hasAccess) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Project not found.');
    }
    if (!access.isEditor) {
      throw new AppError(
        ErrorCodeEnum.FORBIDDEN,
        403,
        'Only project editors and owners can delete assets.',
      );
    }

    const objectKey = await this.assetsRepository.deleteAssetAndFile(projectId, assetId);
    if (!objectKey) {
      throw new AppError(ErrorCodeEnum.NOT_FOUND, 404, 'Asset not found.');
    }

    try {
      await this.storage.delete(objectKey);
    } catch {
      // Best-effort cleanup
    }
  }
}
