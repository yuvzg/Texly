import { z } from 'zod';
import type { Request, Response, NextFunction } from 'express';
import type { AIService } from './ai.service.js';
import {
  AcceptProposalRequestSchema,
  CreateConversationRequestSchema,
  CreateAIMessageRequestSchema,
  ErrorCodeEnum,
} from '@texly/shared';
import { AppError } from '../../http/middleware/error-handler.js';

function paramString(val: string | string[] | undefined): string | undefined {
  return Array.isArray(val) ? val[0] : val;
}

export class AIController {
  constructor(private readonly aiService: AIService) {}

  public listModels = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId)
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');

      const models = this.aiService.listAvailableModels();
      res.status(200).json({
        data: models,
        meta: { requestId: req.id, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  };

  public getHealth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId)
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');

      const health = this.aiService.getHealthStats();
      res.status(200).json({
        data: health,
        meta: { requestId: req.id, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  };

  public testConnectivity = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId)
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');

      const TestSchema = z
        .object({
          model: z.string().min(1).max(120).optional(),
          prompt: z.string().min(1).max(500).optional(),
        })
        .optional();
      const parsed = TestSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(ErrorCodeEnum.BAD_REQUEST, 400, 'Invalid AI test payload', {
          issues: parsed.error.issues,
        });
      }

      const result = await this.aiService.testConnectivity(parsed.data);
      res.status(200).json({
        data: result,
        meta: { requestId: req.id, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  };

  public createConversation = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId)
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');

      const projectId = paramString(req.params['projectId']);
      if (!projectId) throw new AppError(ErrorCodeEnum.BAD_REQUEST, 400, 'Missing projectId');

      const parsed = CreateConversationRequestSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        throw new AppError(ErrorCodeEnum.VALIDATION_FAILED, 422, 'Invalid conversation payload', {
          fields: parsed.error.flatten().fieldErrors,
        });
      }

      const conv = await this.aiService.createConversation(userId, projectId, parsed.data);
      res.status(201).json({
        data: conv,
        meta: { requestId: req.id, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  };

  public listConversations = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId)
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');

      const projectId = paramString(req.params['projectId']);
      if (!projectId) throw new AppError(ErrorCodeEnum.BAD_REQUEST, 400, 'Missing projectId');

      const items = await this.aiService.listConversations(userId, projectId);
      res.status(200).json({
        data: items,
        meta: { requestId: req.id, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  };

  public sendMessage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId)
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');

      const conversationId = paramString(req.params['conversationId']);
      if (!conversationId) {
        throw new AppError(ErrorCodeEnum.BAD_REQUEST, 400, 'Missing conversationId');
      }

      const parsed = CreateAIMessageRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(ErrorCodeEnum.VALIDATION_FAILED, 422, 'Invalid AI message payload', {
          fields: parsed.error.flatten().fieldErrors,
        });
      }

      const result = await this.aiService.sendMessage(userId, conversationId, parsed.data);
      res.status(202).json({
        data: result,
        meta: { requestId: req.id, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  };

  public createDocumentProposal = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId)
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');

      const projectId = paramString(req.params['projectId']);
      const documentId = paramString(req.params['documentId']);
      if (!projectId || !documentId) {
        throw new AppError(ErrorCodeEnum.BAD_REQUEST, 400, 'Missing projectId or documentId');
      }

      const parsed = CreateAIMessageRequestSchema.safeParse({
        ...req.body,
        documentId,
      });
      if (!parsed.success) {
        throw new AppError(ErrorCodeEnum.VALIDATION_FAILED, 422, 'Invalid AI proposal request', {
          fields: parsed.error.flatten().fieldErrors,
        });
      }

      const result = await this.aiService.createDocumentProposal(
        userId,
        projectId,
        documentId,
        parsed.data,
      );
      res.status(202).json({
        data: result,
        meta: { requestId: req.id, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  };

  public getProposal = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId)
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');

      const proposalId = paramString(req.params['proposalId']);
      if (!proposalId) throw new AppError(ErrorCodeEnum.BAD_REQUEST, 400, 'Missing proposalId');

      const proposal = await this.aiService.getProposal(userId, proposalId);
      res.status(200).json({
        data: proposal,
        meta: { requestId: req.id, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  };

  public listDocumentProposals = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId)
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');

      const projectId = paramString(req.params['projectId']);
      const documentId = paramString(req.params['documentId']);
      if (!projectId || !documentId) {
        throw new AppError(ErrorCodeEnum.BAD_REQUEST, 400, 'Missing projectId or documentId');
      }

      const limit = req.query['limit'] ? Number(req.query['limit']) : undefined;
      const cursor = typeof req.query['cursor'] === 'string' ? req.query['cursor'] : undefined;

      const proposals = await this.aiService.listDocumentProposals(userId, projectId, documentId, {
        limit,
        cursor,
      });

      res.status(200).json({
        data: proposals,
        meta: { requestId: req.id, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  };

  public cancelProposal = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId)
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');

      const proposalId = paramString(req.params['proposalId']);
      if (!proposalId) throw new AppError(ErrorCodeEnum.BAD_REQUEST, 400, 'Missing proposalId');

      const result = await this.aiService.cancelProposal(userId, proposalId);
      res.status(200).json({
        data: result,
        meta: { requestId: req.id, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  };

  public acceptProposal = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId)
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');

      const proposalId = paramString(req.params['proposalId']);
      if (!proposalId) throw new AppError(ErrorCodeEnum.BAD_REQUEST, 400, 'Missing proposalId');

      const parsed = AcceptProposalRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(ErrorCodeEnum.BAD_REQUEST, 400, 'Invalid accept proposal payload', {
          issues: parsed.error.issues,
        });
      }

      const result = await this.aiService.acceptProposal(
        userId,
        proposalId,
        parsed.data.expectedBaseRevision,
      );
      res.status(200).json({
        data: result,
        meta: { requestId: req.id, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  };

  public rejectProposal = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId)
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');

      const proposalId = paramString(req.params['proposalId']);
      if (!proposalId) throw new AppError(ErrorCodeEnum.BAD_REQUEST, 400, 'Missing proposalId');

      const result = await this.aiService.rejectProposal(userId, proposalId);
      res.status(200).json({
        data: result,
        meta: { requestId: req.id, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  };
}
