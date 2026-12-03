import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import crypto from 'node:crypto';
import { CompilationsService, isTerminalCompilationStatus } from '../compilations.service.js';
import { CompilationsWorker } from '../compilations.worker.js';
import { CompilationsReconciler } from '../compilations.reconciler.js';
import { CompilationsController } from '../compilations.controller.js';
import {
  createCompilationsRouter,
  createProjectCompilationsRouter,
} from '../compilations.routes.js';
import { errorHandler } from '../../../http/middleware/error-handler.js';
import { MemoryIdempotencyStore } from '../../../infrastructure/cache/idempotency.js';
import { MemoryStorageService } from '../../../infrastructure/storage/memory-storage.service.js';
import type { CompilationsRepository } from '../compilations.repository.js';
import type { CompileQueueService } from '../../../infrastructure/queues/compile-queue.service.js';
import type { RealtimeEmitter } from '../../../realtime/realtime-emitter.js';
import type { PrismaClient, CompilationStatus } from '@texly/db';

describe('Compilation Lifecycle, Snapshot, Cancellation & API Unit Tests', () => {
  describe('isTerminalCompilationStatus', () => {
    it('classifies terminal and non-terminal compilation statuses accurately', () => {
      const expected: Record<CompilationStatus, boolean> = {
        QUEUED: false,
        RUNNING: false,
        SUCCEEDED: true,
        FAILED: true,
        CANCELLED: true,
        TIMED_OUT: true,
        SUPERSEDED: true,
      };
      for (const [status, isTerminal] of Object.entries(expected)) {
        expect(isTerminalCompilationStatus(status as CompilationStatus)).toBe(isTerminal);
      }
    });
  });

  describe('CompilationsService', () => {
    const userId = crypto.randomUUID();
    const projectId = crypto.randomUUID();
    const workspaceId = crypto.randomUUID();

    let storage: MemoryStorageService;
    let mockRepo: Record<string, ReturnType<typeof vi.fn>>;
    let mockQueue: Record<string, ReturnType<typeof vi.fn>>;
    let mockRealtime: Record<string, ReturnType<typeof vi.fn>>;
    let mockPrisma: Record<string, unknown>;
    let service: CompilationsService;

    beforeEach(() => {
      storage = new MemoryStorageService('test-bucket');
      mockRepo = {
        findActiveByProject: vi.fn().mockResolvedValue([]),
        countActiveByUser: vi.fn().mockResolvedValue(0),
        findActiveByUser: vi.fn().mockResolvedValue([]),
        countByUserSince: vi.fn().mockResolvedValue(0),
        findSuccessfulByHash: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockImplementation(async (data) => ({
          ...data,
          id: data.id ?? crypto.randomUUID(),
          queuedAt: data.queuedAt ?? new Date(),
          startedAt: null,
          finishedAt: null,
          durationMs: null,
          errorCode: null,
          errorCount: 0,
          warningCount: 0,
          pageCount: null,
          pdfKey: null,
          pdfSizeBytes: null,
          synctexKey: null,
          logKey: null,
        })),
        update: vi.fn().mockResolvedValue({}),
        updateIfStatusIn: vi.fn().mockResolvedValue(true),
        findById: vi.fn(),
      };
      mockQueue = {
        addCompileJob: vi.fn().mockResolvedValue(undefined),
        removeJob: vi.fn().mockResolvedValue(true),
        publishCancellation: vi.fn().mockResolvedValue(undefined),
        getJobState: vi.fn().mockResolvedValue('waiting'),
      };
      mockRealtime = {
        emitCompilationQueued: vi.fn().mockResolvedValue(undefined),
        emitCompilationStarted: vi.fn().mockResolvedValue(undefined),
        emitCompilationFinished: vi.fn().mockResolvedValue(undefined),
      };

      const projectRecord = {
        id: projectId,
        workspaceId,
        name: 'Test Paper',
        engine: 'PDFLATEX',
        bibTool: 'AUTO',
        mainFileId: null,
        createdById: userId,
        workspace: {
          members: [{ userId, role: 'OWNER' }],
          subscription: { status: 'ACTIVE', plan: 'PRO' },
        },
        members: [{ userId, role: 'OWNER' }],
      };

      mockPrisma = {
        project: {
          findUnique: vi.fn().mockResolvedValue(projectRecord),
        },
        $transaction: vi.fn().mockImplementation(async (fn) => {
          return fn(mockPrisma);
        }),
        projectFile: {
          findMany: vi.fn().mockResolvedValue([
            {
              id: crypto.randomUUID(),
              name: 'paper.tex',
              path: 'paper.tex',
              nodeType: 'FILE',
              deletedAt: null,
              document: {
                id: crypto.randomUUID(),
                content: '\\documentclass{article}\n\\begin{document}Hello\\end{document}',
                revision: 3,
              },
              asset: null,
            },
          ]),
        },
      };

      service = new CompilationsService(
        mockPrisma as unknown as PrismaClient,
        mockRepo as unknown as CompilationsRepository,
        storage,
        mockQueue as unknown as CompileQueueService,
        mockRealtime as unknown as RealtimeEmitter,
      );
    });

    it('auto-detects unique \\documentclass .tex file and enqueues with PRO priority', async () => {
      const res = await service.createCompilation(userId, projectId, {
        trigger: 'MANUAL',
        draft: false,
      });

      expect(res.cacheHit).toBe(false);
      expect(res.compilation.mainFilePath).toBe('paper.tex');
      expect(mockQueue['addCompileJob']).toHaveBeenCalledTimes(1);
      // Pro plan gets priority 1
      expect(mockQueue['addCompileJob']!.mock.calls[0]![1]).toBe(1);
    });

    it('rejects with NO_MAIN_FILE when multiple .tex files have \\documentclass and none is selected', async () => {
      (
        mockPrisma['projectFile'] as { findMany: ReturnType<typeof vi.fn> }
      ).findMany.mockResolvedValue([
        {
          id: crypto.randomUUID(),
          name: 'a.tex',
          path: 'a.tex',
          nodeType: 'FILE',
          deletedAt: null,
          document: { id: crypto.randomUUID(), content: '\\documentclass{article}', revision: 1 },
          asset: null,
        },
        {
          id: crypto.randomUUID(),
          name: 'b.tex',
          path: 'b.tex',
          nodeType: 'FILE',
          deletedAt: null,
          document: { id: crypto.randomUUID(), content: '\\documentclass{report}', revision: 1 },
          asset: null,
        },
      ]);

      await expect(
        service.createCompilation(userId, projectId, { trigger: 'MANUAL', draft: false }),
      ).rejects.toThrow(/main document is required/i);
    });

    it('cleans up uploaded inputsKey when BullMQ enqueue fails', async () => {
      mockQueue['addCompileJob']!.mockRejectedValueOnce(new Error('Redis down'));
      const deleteSpy = vi.spyOn(storage, 'delete');

      await expect(
        service.createCompilation(userId, projectId, { trigger: 'MANUAL', draft: false }),
      ).rejects.toThrow(/unavailable/i);

      expect(deleteSpy).toHaveBeenCalledTimes(1);
      expect(mockRepo['update']).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ status: 'FAILED', errorCode: 'QUEUE_UNAVAILABLE' }),
      );
    });

    it('rejects cancellation when compilation is already TIMED_OUT', async () => {
      const compilationId = crypto.randomUUID();
      mockRepo['findById']!.mockResolvedValue({
        id: compilationId,
        projectId,
        status: 'TIMED_OUT',
      });

      await expect(service.cancelCompilation(userId, compilationId)).rejects.toThrow(
        /terminal state 'TIMED_OUT'/i,
      );
    });

    it('publishes active cancellation signal when cancelling a RUNNING compilation', async () => {
      const compilationId = crypto.randomUUID();
      mockRepo['findById']!.mockResolvedValue({
        id: compilationId,
        projectId,
        status: 'RUNNING',
      });

      const res = await service.cancelCompilation(userId, compilationId);
      expect(res.cancelled).toBe(true);
      expect(mockRepo['updateIfStatusIn']).toHaveBeenCalledWith(
        compilationId,
        ['QUEUED', 'RUNNING'],
        expect.objectContaining({ status: 'CANCELLED', errorCode: 'CANCELLED_BY_USER' }),
      );
      expect(mockQueue['publishCancellation']).toHaveBeenCalledWith(compilationId);
      expect(mockRealtime['emitCompilationFinished']).toHaveBeenCalledWith(
        expect.objectContaining({ compilationId, status: 'CANCELLED' }),
      );
    });

    it('denies access to non-members (404) and viewers (403) on compile', async () => {
      const outsiderId = crypto.randomUUID();
      (
        mockPrisma['project'] as { findUnique: ReturnType<typeof vi.fn> }
      ).findUnique.mockResolvedValueOnce({
        id: projectId,
        workspaceId,
        name: 'Test',
        engine: 'PDFLATEX',
        bibTool: 'AUTO',
        mainFileId: null,
        createdById: userId,
        workspace: { members: [], subscription: null },
        members: [],
      });

      await expect(
        service.createCompilation(outsiderId, projectId, { trigger: 'MANUAL', draft: false }),
      ).rejects.toThrow(/Project not found/i);

      const viewerId = crypto.randomUUID();
      (
        mockPrisma['project'] as { findUnique: ReturnType<typeof vi.fn> }
      ).findUnique.mockResolvedValue({
        id: projectId,
        workspaceId,
        name: 'Test',
        engine: 'PDFLATEX',
        bibTool: 'AUTO',
        mainFileId: null,
        createdById: userId,
        workspace: { members: [], subscription: null },
        members: [{ userId: viewerId, role: 'VIEWER' }],
      });

      await expect(
        service.createCompilation(viewerId, projectId, { trigger: 'MANUAL', draft: false }),
      ).rejects.toThrow(/EDITORS and OWNERS/i);
    });
  });

  describe('CompilationsWorker', () => {
    it('marks FAILED(INFRA_ARTIFACT_MISSING) when PDF artifact is missing in storage', async () => {
      const compilationId = crypto.randomUUID();
      const projectId = crypto.randomUUID();
      const workspaceId = crypto.randomUUID();
      const storage = new MemoryStorageService('test-bucket');

      const mockRepo = {
        findById: vi.fn().mockResolvedValue({
          id: compilationId,
          projectId,
          status: 'RUNNING',
          queuedAt: new Date(Date.now() - 5000),
          startedAt: null,
          project: { workspaceId },
        }),
        updateIfStatusIn: vi.fn().mockResolvedValue(true),
        createLogs: vi.fn().mockResolvedValue(undefined),
      };
      const mockRealtime = {
        emitCompilationFinished: vi.fn().mockResolvedValue(undefined),
      };
      const mockPrisma = {
        $transaction: vi.fn().mockImplementation(async (fn) => fn(mockPrisma)),
      };

      const worker = new CompilationsWorker(
        mockPrisma as unknown as PrismaClient,
        mockRepo as unknown as CompilationsRepository,
        storage,
        mockRealtime as unknown as RealtimeEmitter,
        {},
      );

      await worker.handleFinished({
        version: 1,
        compilationId,
        projectId,
        status: 'SUCCEEDED',
        exitCode: 0,
        durationMs: 1200,
        errorCount: 0,
        warningCount: 0,
        pageCount: 1,
        diagnostics: [],
        outputs: { pdfKey: 'output.pdf', logKey: 'compile.log' },
        outputSizes: { pdfBytes: 1024, logBytes: 128 },
      });

      expect(mockRepo.updateIfStatusIn).toHaveBeenCalledWith(
        compilationId,
        ['QUEUED', 'RUNNING'],
        expect.objectContaining({
          status: 'FAILED',
          errorCode: 'INFRA_ARTIFACT_MISSING',
          pdfKey: null,
          startedAt: expect.any(Date),
        }),
        mockPrisma,
      );
      expect(mockRealtime.emitCompilationFinished).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'FAILED', hasPdf: false }),
      );
    });
  });

  describe('CompilationsReconciler', () => {
    it('recovers stale QUEUED jobs with RESULT_LOST when BullMQ job completed without result', async () => {
      const compilationId = crypto.randomUUID();
      const projectId = crypto.randomUUID();

      const mockRepo = {
        findStaleQueued: vi.fn().mockResolvedValue([{ id: compilationId, projectId }]),
        findStaleRunning: vi.fn().mockResolvedValue([]),
        updateIfStatusIn: vi.fn().mockResolvedValue(true),
      };
      const mockQueue = {
        getJobState: vi.fn().mockResolvedValue('completed'),
      };
      const mockRealtime = {
        emitCompilationFinished: vi.fn().mockResolvedValue(undefined),
      };

      const reconciler = new CompilationsReconciler(
        mockRepo as unknown as CompilationsRepository,
        mockQueue as unknown as CompileQueueService,
        mockRealtime as unknown as RealtimeEmitter,
      );

      const res = await reconciler.reconcile();
      expect(res.recoveredQueued).toBe(1);
      expect(mockRepo.updateIfStatusIn).toHaveBeenCalledWith(
        compilationId,
        ['QUEUED'],
        expect.objectContaining({ status: 'FAILED', errorCode: 'RESULT_LOST' }),
      );
    });
  });

  describe('CompilationsController Validation & Idempotency', () => {
    it('validates UUID params, query params, and replays Idempotency-Key responses', async () => {
      const userId = crypto.randomUUID();
      const projectId = crypto.randomUUID();
      const compilationId = crypto.randomUUID();

      const mockService = {
        createCompilation: vi.fn().mockResolvedValue({
          cacheHit: false,
          compilation: {
            id: compilationId,
            projectId,
            status: 'QUEUED',
            trigger: 'MANUAL',
            engine: 'PDFLATEX',
            bibTool: 'AUTO',
            mainFilePath: 'main.tex',
            queuedAt: new Date().toISOString(),
            errorCount: 0,
            warningCount: 0,
            hasPdf: false,
            cacheHit: false,
          },
        }),
        listCompilations: vi.fn().mockResolvedValue({ items: [] }),
      };

      const idempotencyStore = new MemoryIdempotencyStore();
      const controller = new CompilationsController(
        mockService as unknown as CompilationsService,
        idempotencyStore,
      );

      const app = express();
      app.use(express.json());
      const fakeAuth = (
        req: express.Request,
        _res: express.Response,
        next: express.NextFunction,
      ) => {
        req.user = {
          id: userId,
          email: 'u@texly.test',
          name: 'User',
        } as unknown as NonNullable<express.Request['user']>;
        next();
      };
      app.use(
        '/projects/:projectId/compilations',
        createProjectCompilationsRouter({ controller, authMiddleware: fakeAuth }),
      );
      app.use('/compilations', createCompilationsRouter({ controller, authMiddleware: fakeAuth }));
      app.use(errorHandler);

      // Invalid UUID returns 422
      const badUuidRes = await request(app).get('/compilations/not-a-uuid');
      expect(badUuidRes.status).toBe(422);

      // Invalid status query param returns 422
      const badQueryRes = await request(app).get(
        `/projects/${projectId}/compilations?status=INVALID_STATUS`,
      );
      expect(badQueryRes.status).toBe(422);

      // Idempotency-Key replay
      const idemKey = crypto.randomUUID();
      const first = await request(app)
        .post(`/projects/${projectId}/compilations`)
        .set('Idempotency-Key', idemKey)
        .send({ trigger: 'MANUAL' });
      expect(first.status).toBe(202);

      const second = await request(app)
        .post(`/projects/${projectId}/compilations`)
        .set('Idempotency-Key', idemKey)
        .send({ trigger: 'MANUAL' });
      expect(second.status).toBe(202);
      expect(second.body.data.id).toBe(compilationId);
      expect(mockService.createCompilation).toHaveBeenCalledTimes(1);
    });
  });
});
