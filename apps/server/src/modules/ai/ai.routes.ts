import { Router, type RequestHandler } from 'express';
import type { AIController } from './ai.controller.js';

export interface AIRouterOptions {
  controller: AIController;
  authMiddleware: RequestHandler;
  originMiddleware?: RequestHandler | undefined;
}

export function createAIRouter(options: AIRouterOptions): Router {
  const router = Router();

  if (options.originMiddleware) {
    router.use(options.originMiddleware);
  }
  router.use(options.authMiddleware);

  router.get('/models', options.controller.listModels);
  router.get('/health', options.controller.getHealth);
  router.post('/test', options.controller.testConnectivity);
  router.post('/conversations/:conversationId/messages', options.controller.sendMessage);
  router.get('/proposals/:proposalId', options.controller.getProposal);
  router.post('/proposals/:proposalId/accept', options.controller.acceptProposal);
  router.post('/proposals/:proposalId/reject', options.controller.rejectProposal);
  router.delete('/proposals/:proposalId', options.controller.cancelProposal);

  return router;
}

export function createProjectAIRouter(options: AIRouterOptions): Router {
  const router = Router({ mergeParams: true });

  if (options.originMiddleware) {
    router.use(options.originMiddleware);
  }
  router.use(options.authMiddleware);

  router.post('/conversations', options.controller.createConversation);
  router.get('/conversations', options.controller.listConversations);

  return router;
}

export function createDocumentAIProposalsRouter(options: AIRouterOptions): Router {
  const router = Router({ mergeParams: true });

  if (options.originMiddleware) {
    router.use(options.originMiddleware);
  }
  router.use(options.authMiddleware);

  router.post('/', options.controller.createDocumentProposal);
  router.get('/', options.controller.listDocumentProposals);

  return router;
}
