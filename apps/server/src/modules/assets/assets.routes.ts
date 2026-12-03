import express, { Router, type RequestHandler } from 'express';
import type { AssetsController } from './assets.controller.js';

export interface AssetsRouterOptions {
  controller: AssetsController;
  authMiddleware: RequestHandler;
  originMiddleware?: RequestHandler;
}

export function createAssetsRouter(options: AssetsRouterOptions): Router {
  const router = Router({ mergeParams: true });

  if (options.originMiddleware) {
    router.use(options.originMiddleware);
  }
  router.use(options.authMiddleware);

  router.post('/uploads', options.controller.initUpload);
  router.put(
    '/uploads/:assetId/content',
    express.raw({ type: '*/*', limit: '16mb' }),
    options.controller.uploadContent,
  );
  router.post('/uploads/:assetId/complete', options.controller.completeUpload);
  router.delete('/uploads/:assetId', options.controller.cancelUpload);
  router.get('/:assetId/content', options.controller.getContent);

  return router;
}
