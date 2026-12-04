import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import { setupTestDatabase, type TestDatabase } from './test-db.js';
import { MockLLMProvider } from '@texly/llm';
import type { StructuredLLMResponse } from '@texly/shared';
import { createApp } from '../http/app.js';
import { buildContainer } from '../container.js';
import type { AIQueueService } from '../infrastructure/queues/ai-queue.service.js';
import type { CompileQueueService } from '../infrastructure/queues/compile-queue.service.js';

describe('Phase 14: AI Proposal API & Lifecycle Integration', () => {
  let db: TestDatabase;
  let app: ReturnType<typeof createApp>;
  let container: ReturnType<typeof buildContainer>;
  let mockProvider: MockLLMProvider;
  const enqueuedJobs: Array<Record<string, unknown>> = [];

  let editorToken: string;
  let viewerToken: string;
  let projectId: string;
  let documentId: string;
  let conversationId: string;
  let proposalId: string;

  beforeAll(async () => {
    db = await setupTestDatabase();
    mockProvider = new MockLLMProvider();
    mockProvider.setResponse<StructuredLLMResponse>({
      summary: 'Added abstract section.',
      edits: [
        {
          id: 'op-1',
          op: 'insert_after',
          anchor: '\\begin{document}',
          content: '\n\\begin{abstract}Test abstract.\\end{abstract}',
        },
      ],
      warnings: [],
    });

    const mockAIQueue = {
      addGenerateJob: vi.fn(async (job: Record<string, unknown>) => {
        enqueuedJobs.push(job);
      }),
      removeJob: vi.fn().mockResolvedValue(true),
      publishCancellation: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
    } as unknown as AIQueueService;

    const mockCompileQueue = {
      addCompileJob: vi.fn().mockResolvedValue(undefined),
      removeJob: vi.fn().mockResolvedValue(false),
      publishCancellation: vi.fn().mockResolvedValue(undefined),
      getJobState: vi.fn().mockResolvedValue('waiting'),
      close: vi.fn().mockResolvedValue(undefined),
    } as unknown as CompileQueueService;

    container = buildContainer({
      db: db.db,
      aiQueueService: mockAIQueue,
      compileQueueService: mockCompileQueue,
      aiProviders: [mockProvider],
      envOverrides: {
        NODE_ENV: 'test',
        PWNED_PASSWORDS_ENABLED: false,
      },
    });
    app = createApp({ container });

    // Register editor & viewer
    const edRes = await request(app).post('/api/v1/auth/register').send({
      email: 'ai-editor@texly.app',
      name: 'AI Editor',
      password: 'Password123!',
    });
    editorToken = edRes.body.data.accessToken;

    const vwRes = await request(app).post('/api/v1/auth/register').send({
      email: 'ai-viewer@texly.app',
      name: 'AI Viewer',
      password: 'Password123!',
    });
    viewerToken = vwRes.body.data.accessToken;
    const viewerId = vwRes.body.data.user.id;

    // Create project
    const wsRes = await request(app)
      .get('/api/v1/workspaces')
      .set('Authorization', `Bearer ${editorToken}`);
    const workspaceId = wsRes.body.data[0].id;

    const projRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${editorToken}`)
      .send({
        name: 'AI Proposal Test Project',
        workspaceId,
        template: 'blank',
      });
    projectId = projRes.body.data.id;

    // Add viewer as VIEWER
    await db.db.client.projectMember.create({
      data: { projectId, userId: viewerId, role: 'VIEWER' },
    });

    const docRes = await request(app)
      .get(`/api/v1/projects/${projectId}/documents/main`)
      .set('Authorization', `Bearer ${editorToken}`);
    documentId = docRes.body.data.id;
  });

  afterAll(async () => {
    await db.cleanup();
  });

  it('creates an AI conversation and queues a proposal while enforcing single-active-proposal', async () => {
    const convRes = await request(app)
      .post(`/api/v1/projects/${projectId}/ai/conversations`)
      .set('Authorization', `Bearer ${editorToken}`)
      .send({ title: 'Test Thread' });

    expect(convRes.status).toBe(201);
    conversationId = convRes.body.data.id;

    // Viewer cannot create a proposal
    const forbiddenRes = await request(app)
      .post(`/api/v1/projects/${projectId}/documents/${documentId}/ai-proposals`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        content: 'Add an abstract',
        baseRevision: 1,
        model: 'mock-provider:mock-model-1',
      });
    expect(forbiddenRes.status).toBe(403);

    // Editor queues proposal
    const msgRes = await request(app)
      .post(`/api/v1/ai/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${editorToken}`)
      .send({
        content: 'Add an abstract',
        documentId,
        baseRevision: 1,
        model: 'mock-provider:mock-model-1',
      });

    expect(msgRes.status).toBe(202);
    expect(msgRes.body.data.proposal.status).toBe('QUEUED');
    proposalId = msgRes.body.data.proposal.id;
    expect(enqueuedJobs).toHaveLength(1);

    // Second concurrent proposal on same document is rejected with 409
    const conflictRes = await request(app)
      .post(`/api/v1/projects/${projectId}/documents/${documentId}/ai-proposals`)
      .set('Authorization', `Bearer ${editorToken}`)
      .send({
        content: 'Another edit',
        baseRevision: 1,
        model: 'mock-provider:mock-model-1',
      });
    expect(conflictRes.status).toBe(409);
  });

  it('processes queued proposal via AIWorker without modifying the authoritative document', async () => {
    const beforeDoc = await db.db.client.document.findUnique({ where: { id: documentId } });

    await container.aiWorker.processJob({
      id: proposalId,
      data: enqueuedJobs[0],
    } as never);

    const afterDoc = await db.db.client.document.findUnique({ where: { id: documentId } });
    expect(afterDoc?.content).toBe(beforeDoc?.content);
    expect(afterDoc?.revision).toBe(beforeDoc?.revision);

    const getRes = await request(app)
      .get(`/api/v1/ai/proposals/${proposalId}`)
      .set('Authorization', `Bearer ${editorToken}`);

    expect(getRes.status).toBe(200);
    expect(getRes.body.data.status).toBe('PENDING');
    expect(getRes.body.data.proposedContent).toContain('\\begin{abstract}');
    expect(getRes.body.data.summary).toBe('Added abstract section.');

    const listRes = await request(app)
      .get(`/api/v1/projects/${projectId}/documents/${documentId}/ai-proposals`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
  });

  it('cancels an active PENDING proposal and allows queuing a new one', async () => {
    const cancelRes = await request(app)
      .delete(`/api/v1/ai/proposals/${proposalId}`)
      .set('Authorization', `Bearer ${editorToken}`);

    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.cancelled).toBe(true);

    const nextRes = await request(app)
      .post(`/api/v1/projects/${projectId}/documents/${documentId}/ai-proposals`)
      .set('Authorization', `Bearer ${editorToken}`)
      .send({
        content: 'Polish conclusion',
        baseRevision: 1,
        model: 'mock-provider:mock-model-1',
      });
    expect(nextRes.status).toBe(202);
  });

  describe('Phase 16: Proposal Acceptance, Rejection, Conflicts & Reconciler', () => {
    let secondProposalId: string;

    it('rejects a PENDING proposal and blocks VIEWER from accept/reject', async () => {
      const pendingList = await db.db.client.aIProposal.findMany({
        where: { documentId, status: 'QUEUED' },
        orderBy: { createdAt: 'desc' },
      });
      secondProposalId = pendingList[0]!.id;

      // Process second proposal so it becomes PENDING
      const secondJob = enqueuedJobs[enqueuedJobs.length - 1]!;
      await container.aiWorker.processJob({
        id: secondProposalId,
        data: secondJob,
      } as never);

      // VIEWER cannot accept or reject
      const viewerReject = await request(app)
        .post(`/api/v1/ai/proposals/${secondProposalId}/reject`)
        .set('Authorization', `Bearer ${viewerToken}`);
      expect(viewerReject.status).toBe(403);

      const viewerAccept = await request(app)
        .post(`/api/v1/ai/proposals/${secondProposalId}/accept`)
        .set('Authorization', `Bearer ${viewerToken}`)
        .send({ expectedBaseRevision: 1 });
      expect(viewerAccept.status).toBe(403);

      // EDITOR rejects proposal -> document remains unchanged
      const beforeDoc = await db.db.client.document.findUnique({ where: { id: documentId } });
      const rejectRes = await request(app)
        .post(`/api/v1/ai/proposals/${secondProposalId}/reject`)
        .set('Authorization', `Bearer ${editorToken}`);
      expect(rejectRes.status).toBe(200);
      expect(rejectRes.body.data.status).toBe('REJECTED');

      const afterDoc = await db.db.client.document.findUnique({ where: { id: documentId } });
      expect(afterDoc?.content).toBe(beforeDoc?.content);
      expect(afterDoc?.revision).toBe(beforeDoc?.revision);

      // Idempotent second reject
      const rejectAgain = await request(app)
        .post(`/api/v1/ai/proposals/${secondProposalId}/reject`)
        .set('Authorization', `Bearer ${editorToken}`);
      expect(rejectAgain.status).toBe(200);
      expect(rejectAgain.body.data.status).toBe('REJECTED');

      // Cannot accept a REJECTED proposal
      const acceptRejected = await request(app)
        .post(`/api/v1/ai/proposals/${secondProposalId}/accept`)
        .set('Authorization', `Bearer ${editorToken}`)
        .send({ expectedBaseRevision: 1 });
      expect(acceptRejected.status).toBe(409);
    });

    it('accepts a valid PENDING proposal atomically and rejects stale revisions', async () => {
      // Queue and process a fresh proposal at revision 1
      const createRes = await request(app)
        .post(`/api/v1/projects/${projectId}/documents/${documentId}/ai-proposals`)
        .set('Authorization', `Bearer ${editorToken}`)
        .send({
          content: 'Add abstract',
          baseRevision: 1,
          model: 'mock-provider:mock-model-1',
        });
      expect(createRes.status).toBe(202);
      const acceptTargetId = createRes.body.data.proposal.id as string;
      const jobData = enqueuedJobs[enqueuedJobs.length - 1]!;
      await container.aiWorker.processJob({ id: acceptTargetId, data: jobData } as never);

      // Stale expectedBaseRevision -> 409
      const staleRes = await request(app)
        .post(`/api/v1/ai/proposals/${acceptTargetId}/accept`)
        .set('Authorization', `Bearer ${editorToken}`)
        .send({ expectedBaseRevision: 99 });
      expect(staleRes.status).toBe(409);

      // Valid accept -> 200, increments revision, writes AI_ACCEPT version
      const acceptRes = await request(app)
        .post(`/api/v1/ai/proposals/${acceptTargetId}/accept`)
        .set('Authorization', `Bearer ${editorToken}`)
        .send({ expectedBaseRevision: 1 });
      expect(acceptRes.status).toBe(200);
      expect(acceptRes.body.data).toMatchObject({
        documentId,
        revision: 2,
        proposalId: acceptTargetId,
        status: 'ACCEPTED',
      });

      const updatedDoc = await db.db.client.document.findUnique({ where: { id: documentId } });
      expect(updatedDoc?.revision).toBe(2);
      expect(updatedDoc?.content).toContain('\\begin{abstract}');

      const version = await db.db.client.documentVersion.findFirst({
        where: { documentId, revision: 2 },
      });
      expect(version?.source).toBe('AI_ACCEPT');

      // Double-accept returns 409
      const doubleAccept = await request(app)
        .post(`/api/v1/ai/proposals/${acceptTargetId}/accept`)
        .set('Authorization', `Bearer ${editorToken}`)
        .send({ expectedBaseRevision: 1 });
      expect(doubleAccept.status).toBe(409);
    });

    it('rejects acceptance when document revision drifted or proposal expired, and reconciles abandoned jobs', async () => {
      // Queue & process proposal at revision 2
      const createRes = await request(app)
        .post(`/api/v1/projects/${projectId}/documents/${documentId}/ai-proposals`)
        .set('Authorization', `Bearer ${editorToken}`)
        .send({
          content: 'Add another note',
          baseRevision: 2,
          model: 'mock-provider:mock-model-1',
        });
      expect(createRes.status).toBe(202);
      const driftedProposalId = createRes.body.data.proposal.id as string;
      const jobData = enqueuedJobs[enqueuedJobs.length - 1]!;
      await container.aiWorker.processJob({ id: driftedProposalId, data: jobData } as never);

      // Simulate concurrent manual edit advancing document revision to 3
      await db.db.client.document.update({
        where: { id: documentId },
        data: { revision: 3 },
      });

      const conflictAccept = await request(app)
        .post(`/api/v1/ai/proposals/${driftedProposalId}/accept`)
        .set('Authorization', `Bearer ${editorToken}`)
        .send({ expectedBaseRevision: 2 });
      expect(conflictAccept.status).toBe(409);

      // Simulate abandoned GENERATING proposal (>5 min old) & expired PENDING proposal
      await db.db.client.aIProposal.update({
        where: { id: driftedProposalId },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });

      const expiredAccept = await request(app)
        .post(`/api/v1/ai/proposals/${driftedProposalId}/accept`)
        .set('Authorization', `Bearer ${editorToken}`)
        .send({ expectedBaseRevision: 2 });
      expect(expiredAccept.status).toBe(409);

      const expiredRow = await db.db.client.aIProposal.findUnique({
        where: { id: driftedProposalId },
      });
      expect(expiredRow?.status).toBe('EXPIRED');

      // Test AIReconciler recovery of abandoned GENERATING proposal
      const abandonedMsg = await db.db.client.aIMessage.create({
        data: {
          conversationId,
          role: 'USER',
          content: 'Abandoned job test',
        },
      });
      const abandoned = await db.db.client.aIProposal.create({
        data: {
          conversationId,
          requestMessageId: abandonedMsg.id,
          documentId,
          baseRevision: 3,
          baseContentHash: '0'.repeat(64),
          provider: 'mock-provider',
          model: 'mock-model-1',
          promptVersion: 'v1',
          scope: { kind: 'document' },
          contextManifest: {},
          expiresAt: new Date(Date.now() + 60_000),
          status: 'GENERATING',
          updatedAt: new Date(Date.now() - 10 * 60_000),
        },
      });

      const summary = await container.aiReconciler.reconcile();
      expect(summary.abandonedRecovered).toBeGreaterThanOrEqual(1);

      const recovered = await db.db.client.aIProposal.findUnique({
        where: { id: abandoned.id },
      });
      expect(recovered?.status).toBe('FAILED');
      expect(recovered?.errorCode).toBe('ABANDONED_GENERATING_JOB');
    });
  });
});
