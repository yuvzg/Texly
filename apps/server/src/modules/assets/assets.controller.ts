import type { Request, Response, NextFunction } from 'express';
import {
  CompleteAssetUploadRequestSchema,
  ErrorCodeEnum,
  UploadAssetInitRequestSchema,
} from '@texly/shared';
import { AppError } from '../../http/middleware/error-handler.js';
import type { AssetsService } from './assets.service.js';

export class AssetsController {
  constructor(private readonly assetsService: AssetsService) {}

  public initUpload = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { projectId } = req.params as { projectId: string };
      const userId = req.user?.id;
      if (!userId) {
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Unauthorized');
      }

      const parsed = UploadAssetInitRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(
          ErrorCodeEnum.VALIDATION_FAILED,
          422,
          parsed.error.issues[0]?.message ?? 'Invalid asset upload request.',
        );
      }

      const data = await this.assetsService.initUpload(projectId, userId, parsed.data);
      res.status(201).json({
        data,
        meta: {
          requestId: req.id,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  };

  public uploadContent = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { projectId, assetId } = req.params as { projectId: string; assetId: string };
      const userId = req.user?.id;
      if (!userId) {
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Unauthorized');
      }

      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const contentType = req.headers['content-type'];
      const data = await this.assetsService.uploadAssetContent(
        projectId,
        assetId,
        userId,
        buffer,
        typeof contentType === 'string' ? contentType : undefined,
      );

      res.status(200).json({
        data,
        meta: {
          requestId: req.id,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  };

  public completeUpload = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { projectId, assetId } = req.params as { projectId: string; assetId: string };
      const userId = req.user?.id;
      if (!userId) {
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Unauthorized');
      }

      const parsed = CompleteAssetUploadRequestSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        throw new AppError(
          ErrorCodeEnum.VALIDATION_FAILED,
          422,
          parsed.error.issues[0]?.message ?? 'Invalid complete upload payload.',
        );
      }

      const data = await this.assetsService.completeUpload(
        projectId,
        assetId,
        userId,
        parsed.data.sha256,
      );
      res.status(200).json({
        data,
        meta: {
          requestId: req.id,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  };

  public getContent = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { projectId, assetId } = req.params as { projectId: string; assetId: string };
      const userId = req.user?.id;
      if (!userId) {
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Unauthorized');
      }

      const { buffer, mimeType, fileName } = await this.assetsService.getAssetContent(
        projectId,
        assetId,
        userId,
      );

      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Content-Disposition', `inline; filename="${fileName.replace(/"/g, '')}"`);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.status(200).send(buffer);
    } catch (err) {
      next(err);
    }
  };

  public cancelUpload = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { projectId, assetId } = req.params as { projectId: string; assetId: string };
      const userId = req.user?.id;
      if (!userId) {
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Unauthorized');
      }

      await this.assetsService.cancelUpload(projectId, assetId, userId);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };
}
