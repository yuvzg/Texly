import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import {
  CreateCompilationRequestSchema,
  SyncTexForwardRequestSchema,
  SyncTexInverseRequestSchema,
  CompilationStatusSchema,
  UuidSchema,
  ErrorCodeEnum,
} from '@texly/shared';
import type { CompilationsService } from './compilations.service.js';
import type { IdempotencyStore } from '../../infrastructure/cache/idempotency.js';
import { AppError } from '../../http/middleware/error-handler.js';

const ListCompilationsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: UuidSchema.optional(),
  status: CompilationStatusSchema.optional(),
});

function getParam(param: string | string[] | undefined): string | undefined {
  if (!param) return undefined;
  return Array.isArray(param) ? param[0] : param;
}

function parseUuidParam(
  param: string | string[] | undefined,
  label: string,
): string {
  const raw = getParam(param);
  if (!raw) {
    throw new AppError(ErrorCodeEnum.BAD_REQUEST, 400, `${label} is required`);
  }
  const parsed = UuidSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(ErrorCodeEnum.VALIDATION_FAILED, 422, `Invalid ${label} format`);
  }
  return parsed.data;
}

export class CompilationsController {
  constructor(
    private readonly compilationsService: CompilationsService,
    private readonly idempotencyStore?: IdempotencyStore | undefined,
  ) {}

  public create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      }

      const projectId = parseUuidParam(req.params['projectId'], 'projectId');

      const parsedBody = CreateCompilationRequestSchema.safeParse(req.body);
      if (!parsedBody.success) {
        throw new AppError(
          ErrorCodeEnum.VALIDATION_FAILED,
          422,
          'Invalid compilation request parameters',
        );
      }

      const rawIdempotencyKey = req.headers['idempotency-key'];
      const idempotencyKey =
        typeof rawIdempotencyKey === 'string' && rawIdempotencyKey.trim().length > 0
          ? rawIdempotencyKey.trim()
          : undefined;

      const storeKey =
        idempotencyKey && this.idempotencyStore
          ? `idempotency:compile:${userId}:${projectId}:${idempotencyKey}`
          : undefined;

      if (storeKey && this.idempotencyStore) {
        const cached = await this.idempotencyStore.get(storeKey);
        if (cached) {
          res.status(cached.statusCode).json(cached.body);
          return;
        }
      }

      const result = await this.compilationsService.createCompilation(
        userId,
        projectId,
        parsedBody.data,
      );

      const statusCode = result.cacheHit ? 201 : 202;
      const responseBody = {
        data: result.compilation,
        meta: {
          requestId: req.id,
          timestamp: new Date().toISOString(),
        },
      };

      if (storeKey && this.idempotencyStore) {
        await this.idempotencyStore.set(storeKey, { statusCode, body: responseBody });
      }

      res.status(statusCode).json(responseBody);
    } catch (err) {
      next(err);
    }
  };

  public list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      }

      const projectId = parseUuidParam(req.params['projectId'], 'projectId');

      const parsedQuery = ListCompilationsQuerySchema.safeParse(req.query);
      if (!parsedQuery.success) {
        throw new AppError(
          ErrorCodeEnum.VALIDATION_FAILED,
          422,
          'Invalid compilation list query parameters',
        );
      }

      const { limit, cursor, status } = parsedQuery.data;

      const result = await this.compilationsService.listCompilations(userId, projectId, {
        limit,
        cursor,
        status,
      });

      res.status(200).json({
        data: result.items,
        meta: {
          requestId: req.id,
          timestamp: new Date().toISOString(),
          ...(result.nextCursor ? { nextCursor: result.nextCursor } : {}),
        },
      });
    } catch (err) {
      next(err);
    }
  };

  public getLatest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      }

      const projectId = parseUuidParam(req.params['projectId'], 'projectId');

      const compilation = await this.compilationsService.getLatestCompilation(userId, projectId);

      res.status(200).json({
        data: compilation,
        meta: {
          requestId: req.id,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  };

  public getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      }

      const compilationId = parseUuidParam(req.params['compilationId'], 'compilationId');

      const compilation = await this.compilationsService.getCompilation(userId, compilationId);

      res.status(200).json({
        data: compilation,
        meta: {
          requestId: req.id,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  };

  public getLog = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      }

      const compilationId = parseUuidParam(req.params['compilationId'], 'compilationId');

      const raw = req.query['raw'] === '1' || req.query['raw'] === 'true';

      const result = await this.compilationsService.getCompilationLog(userId, compilationId, raw);

      if (result.redirectUrl) {
        res.redirect(302, result.redirectUrl);
        return;
      }

      res.status(200).json({
        data: result.data,
        meta: {
          requestId: req.id,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  };

  public getPdf = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      }

      const compilationId = parseUuidParam(req.params['compilationId'], 'compilationId');

      const download = req.query['download'] === '1' || req.query['download'] === 'true';

      const pdfData = await this.compilationsService.getCompilationPdf(
        userId,
        compilationId,
        download,
      );

      res.setHeader('Cache-Control', 'private, max-age=60');
      res.status(200).json({
        data: pdfData,
        meta: {
          requestId: req.id,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  };

  public cancel = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      }

      const compilationId = parseUuidParam(req.params['compilationId'], 'compilationId');

      const result = await this.compilationsService.cancelCompilation(userId, compilationId);

      res.status(202).json({
        data: result,
        meta: {
          requestId: req.id,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  };

  public syncTexForward = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      }

      const compilationId = parseUuidParam(req.params['compilationId'], 'compilationId');

      const parsed = SyncTexForwardRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(
          ErrorCodeEnum.VALIDATION_FAILED,
          422,
          'Invalid forward SyncTeX parameters',
        );
      }

      const result = await this.compilationsService.syncTexForward(
        userId,
        compilationId,
        parsed.data,
      );

      res.status(200).json({
        data: result,
        meta: {
          requestId: req.id,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  };

  public syncTexInverse = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      }

      const compilationId = parseUuidParam(req.params['compilationId'], 'compilationId');

      const parsed = SyncTexInverseRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(
          ErrorCodeEnum.VALIDATION_FAILED,
          422,
          'Invalid inverse SyncTeX parameters',
        );
      }

      const result = await this.compilationsService.syncTexInverse(
        userId,
        compilationId,
        parsed.data,
      );

      res.status(200).json({
        data: result,
        meta: {
          requestId: req.id,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  };
}
