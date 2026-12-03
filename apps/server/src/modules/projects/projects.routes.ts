import { Router, type RequestHandler } from 'express';
import type { ProjectsController } from './projects.controller.js';
import {
  AcceptInviteRequestSchema,
  CreateProjectInviteRequestSchema,
  CreateProjectRequestSchema,
  UpdateProjectMemberRoleRequestSchema,
  UpdateProjectRequestSchema,
  ErrorCodeEnum,
} from '@texly/shared';
import { AppError } from '../../http/middleware/error-handler.js';
import type { RateLimiter } from '../../http/middleware/rate-limiter.js';

export interface ProjectsRouterOptions {
  controller: ProjectsController;
  authMiddleware: RequestHandler;
  originMiddleware?: RequestHandler | undefined;
  rateLimiter?: RateLimiter | undefined;
}

export function createProjectsRouter(options: ProjectsRouterOptions): Router {
  const router = Router();

  if (options.originMiddleware) {
    router.use(options.originMiddleware);
  }
  router.use(options.authMiddleware);

  // POST /projects - create project in workspace
  router.post('/', (req, res, next) => {
    const parseResult = CreateProjectRequestSchema.safeParse(req.body);
    if (!parseResult.success) {
      return next(
        new AppError(ErrorCodeEnum.VALIDATION_FAILED, 422, 'Invalid create project request', {
          fields: parseResult.error.flatten().fieldErrors,
        }),
      );
    }
    req.body = parseResult.data;
    return options.controller.createProject(req, res, next);
  });

  // GET /projects - list user's projects
  router.get('/', options.controller.listProjects);

  // GET /projects/:projectId - get project details
  router.get('/:projectId', options.controller.getProject);

  // PATCH /projects/:projectId - update project settings
  router.patch('/:projectId', (req, res, next) => {
    const parseResult = UpdateProjectRequestSchema.safeParse(req.body);
    if (!parseResult.success) {
      return next(
        new AppError(ErrorCodeEnum.VALIDATION_FAILED, 422, 'Invalid update project request', {
          fields: parseResult.error.flatten().fieldErrors,
        }),
      );
    }
    req.body = parseResult.data;
    return options.controller.updateProject(req, res, next);
  });

  // POST /projects/invites/accept - accept project invitation
  router.post('/invites/accept', (req, res, next) => {
    const parseResult = AcceptInviteRequestSchema.safeParse(req.body);
    if (!parseResult.success) {
      return next(
        new AppError(ErrorCodeEnum.VALIDATION_FAILED, 422, 'Invalid invite acceptance payload', {
          fields: parseResult.error.flatten().fieldErrors,
        }),
      );
    }
    req.body = parseResult.data;
    return options.controller.acceptInvite(req, res, next);
  });

  // DELETE /projects/:projectId - delete project (move to trash)
  router.delete('/:projectId', options.controller.deleteProject);

  // Project Collaboration: Members
  router.get('/:projectId/members', options.controller.listMembers);
  router.patch('/:projectId/members/:userId', (req, res, next) => {
    const parseResult = UpdateProjectMemberRoleRequestSchema.safeParse(req.body);
    if (!parseResult.success) {
      return next(
        new AppError(ErrorCodeEnum.VALIDATION_FAILED, 422, 'Invalid member role payload', {
          fields: parseResult.error.flatten().fieldErrors,
        }),
      );
    }
    req.body = parseResult.data;
    return options.controller.updateMemberRole(req, res, next);
  });
  router.delete('/:projectId/members/:userId', options.controller.removeMember);

  // Project Collaboration: Invitations
  router.get('/:projectId/invites', options.controller.listInvites);

  const inviteRateLimit: RequestHandler = options.rateLimiter
    ? options.rateLimiter.middleware({
        prefix: 'invite:create',
        windowSeconds: 3600,
        limit: 30,
        keyGenerator: (req) => req.user?.id ?? req.ip ?? 'anon',
      })
    : (_req, _res, next) => next();

  router.post('/:projectId/invites', inviteRateLimit, (req, res, next) => {
    const parseResult = CreateProjectInviteRequestSchema.safeParse(req.body);
    if (!parseResult.success) {
      return next(
        new AppError(ErrorCodeEnum.VALIDATION_FAILED, 422, 'Invalid project invite payload', {
          fields: parseResult.error.flatten().fieldErrors,
        }),
      );
    }
    req.body = parseResult.data;
    return options.controller.createInvite(req, res, next);
  });
  router.post(
    '/:projectId/invites/:inviteId/resend',
    inviteRateLimit,
    options.controller.resendInvite,
  );
  router.delete('/:projectId/invites/:inviteId', options.controller.revokeInvite);

  return router;
}
