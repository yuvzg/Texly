import type { Request, Response, NextFunction } from 'express';
import type { ProjectsService } from './projects.service.js';
import type { CreateProjectRequest } from '@texly/shared';
import { AppError } from '../../http/middleware/error-handler.js';
import { ErrorCodeEnum } from '@texly/shared';

export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  public createProject = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      }

      const body = req.body as CreateProjectRequest;
      const project = await this.projectsService.createProject(userId, body);

      res.status(201).json({
        data: project,
        meta: {
          requestId: req.id,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  };

  public listProjects = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      }

      const workspaceId =
        typeof req.query['workspaceId'] === 'string' ? req.query['workspaceId'] : undefined;
      const trashed = req.query['trashed'] === 'true';
      const q = typeof req.query['q'] === 'string' ? req.query['q'] : undefined;

      const projects = await this.projectsService.listProjects(userId, {
        workspaceId,
        trashed,
        query: q,
      });

      res.status(200).json({
        data: projects,
        meta: {
          requestId: req.id,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  };

  public getProject = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      }

      const rawProjectId = req.params['projectId'];
      const projectId = Array.isArray(rawProjectId) ? rawProjectId[0] : rawProjectId;

      if (!projectId) {
        throw new AppError(ErrorCodeEnum.BAD_REQUEST, 400, 'Missing projectId');
      }

      const project = await this.projectsService.getProject(projectId, userId);

      res.status(200).json({
        data: project,
        meta: {
          requestId: req.id,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  };

  public updateProject = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      }

      const rawProjectId = req.params['projectId'];
      const projectId = Array.isArray(rawProjectId) ? rawProjectId[0] : rawProjectId;

      if (!projectId) {
        throw new AppError(ErrorCodeEnum.BAD_REQUEST, 400, 'Missing projectId');
      }

      const project = await this.projectsService.updateProject(projectId, userId, req.body);

      res.status(200).json({
        data: project,
        meta: {
          requestId: req.id,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  };

  public deleteProject = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      }

      const rawProjectId = req.params['projectId'];
      const projectId = Array.isArray(rawProjectId) ? rawProjectId[0] : rawProjectId;

      if (!projectId) {
        throw new AppError(ErrorCodeEnum.BAD_REQUEST, 400, 'Missing projectId');
      }

      await this.projectsService.deleteProject(projectId, userId);

      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  private extractParam(req: Request, name: string): string {
    const raw = req.params[name];
    const val = Array.isArray(raw) ? raw[0] : raw;
    if (!val) {
      throw new AppError(ErrorCodeEnum.BAD_REQUEST, 400, `Missing ${name}`);
    }
    return val;
  }

  public listMembers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId)
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      const projectId = this.extractParam(req, 'projectId');
      const members = await this.projectsService.listMembers(projectId, userId);
      res.status(200).json({
        data: members,
        meta: { requestId: req.id, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  };

  public updateMemberRole = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const actorId = req.user?.id;
      if (!actorId)
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      const projectId = this.extractParam(req, 'projectId');
      const targetUserId = this.extractParam(req, 'userId');
      const member = await this.projectsService.updateMemberRole(
        projectId,
        actorId,
        targetUserId,
        req.body.role,
      );
      res.status(200).json({
        data: member,
        meta: { requestId: req.id, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  };

  public removeMember = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const actorId = req.user?.id;
      if (!actorId)
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      const projectId = this.extractParam(req, 'projectId');
      const targetUserId = this.extractParam(req, 'userId');
      await this.projectsService.removeMember(projectId, actorId, targetUserId);
      res.status(200).json({
        data: { removed: true },
        meta: { requestId: req.id, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  };

  public listInvites = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const actorId = req.user?.id;
      if (!actorId)
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      const projectId = this.extractParam(req, 'projectId');
      const invites = await this.projectsService.listInvites(projectId, actorId);
      res.status(200).json({
        data: invites,
        meta: { requestId: req.id, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  };

  public createInvite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const actorId = req.user?.id;
      if (!actorId)
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      const projectId = this.extractParam(req, 'projectId');
      const originHeader =
        typeof req.headers.origin === 'string' && /^https?:\/\/[^/]+$/i.test(req.headers.origin)
          ? req.headers.origin
          : undefined;
      const invite = await this.projectsService.createInvite(
        projectId,
        actorId,
        req.body.email,
        req.body.role,
        originHeader,
      );
      res.status(201).json({
        data: invite,
        meta: { requestId: req.id, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  };

  public resendInvite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const actorId = req.user?.id;
      if (!actorId)
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      const projectId = this.extractParam(req, 'projectId');
      const inviteId = this.extractParam(req, 'inviteId');
      const originHeader =
        typeof req.headers.origin === 'string' && /^https?:\/\/[^/]+$/i.test(req.headers.origin)
          ? req.headers.origin
          : undefined;
      const invite = await this.projectsService.resendInvite(
        projectId,
        actorId,
        inviteId,
        originHeader,
      );
      res.status(200).json({
        data: invite,
        meta: { requestId: req.id, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  };

  public revokeInvite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const actorId = req.user?.id;
      if (!actorId)
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      const projectId = this.extractParam(req, 'projectId');
      const inviteId = this.extractParam(req, 'inviteId');
      await this.projectsService.revokeInvite(projectId, actorId, inviteId);
      res.status(200).json({
        data: { revoked: true },
        meta: { requestId: req.id, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  };

  public acceptInvite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId)
        throw new AppError(ErrorCodeEnum.UNAUTHENTICATED, 401, 'Authentication required');
      const result = await this.projectsService.acceptInvite(userId, req.body.token);
      res.status(200).json({
        data: result,
        meta: { requestId: req.id, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  };
}
