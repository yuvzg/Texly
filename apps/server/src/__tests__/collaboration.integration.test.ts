import http from 'node:http';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { io as Client, type Socket as ClientSocket } from 'socket.io-client';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { Express } from 'express';
import { setupTestDatabase, type TestDatabase } from './test-db.js';
import { createApp } from '../http/app.js';
import { buildContainer, type AppContainer } from '../container.js';
import { setupSocketServer } from '../realtime/socket-server.js';
import { MockEmailSender } from '../modules/email/email.service.js';
import { MemoryRateLimitStore } from '../http/middleware/rate-limiter.js';
import { MemoryStorageService } from '../infrastructure/storage/memory-storage.service.js';

describe('Phase 18: Collaboration, Presence, Invitations & RBAC Integration', () => {
  let db: TestDatabase;
  let container: AppContainer;
  let app: Express;
  let httpServer: http.Server;
  let baseUrl: string;
  let mockEmailSender: MockEmailSender;

  let ownerToken: string;
  let editorToken: string;
  let outsiderToken: string;
  let editorUserId: string;
  let workspaceId: string;
  let projectId: string;
  let documentId: string;

  function extractTokenFromEmail(emailText: string): string {
    const match = emailText.match(/token=([^\s&"]+)/);
    if (!match?.[1]) throw new Error(`Invite token not found in email: ${emailText}`);
    return decodeURIComponent(match[1]);
  }

  beforeAll(async () => {
    db = await setupTestDatabase();
    mockEmailSender = new MockEmailSender();
    container = buildContainer({
      db: db.db,
      emailSender: mockEmailSender,
      rateLimitStore: new MemoryRateLimitStore(),
      storageService: new MemoryStorageService(),
    });
    app = createApp({ container });
    httpServer = http.createServer(app);

    setupSocketServer({
      httpServer,
      jwtService: container.jwtService,
      realtimeEmitter: container.realtimeEmitter,
      documentsRepository: container.documentsRepo,
      prisma: container.db.client,
      corsAllowedOrigins: ['*'],
    });

    await new Promise<void>((resolve) => {
      httpServer.listen(0, () => resolve());
    });
    const port = (httpServer.address() as AddressInfo).port;
    baseUrl = `http://127.0.0.1:${port}`;

    // Create 3 users & sessions: owner, editor, outsider
    const createTestUser = async (email: string, name: string) => {
      const user = await db.db.client.user.create({
        data: {
          email,
          name,
          passwordHash: 'dummy-hash',
          emailVerifiedAt: new Date(),
        },
      });
      const session = await db.db.client.session.create({
        data: {
          userId: user.id,
          familyId: crypto.randomUUID(),
          tokenHash: crypto.randomBytes(32).toString('hex'),
          expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
        },
      });
      const token = await container.jwtService.signAccessToken({
        sub: user.id,
        sid: session.id,
        email: user.email,
        name: user.name,
      });
      return { user, token };
    };

    const owner = await createTestUser('owner-p18@texly.app', 'Owner User');
    ownerToken = owner.token;

    const editor = await createTestUser('editor-p18@texly.app', 'Editor User');
    editorToken = editor.token;
    editorUserId = editor.user.id;

    const outsider = await createTestUser('outsider-p18@texly.app', 'Outsider User');
    outsiderToken = outsider.token;

    // Owner creates workspace & project
    const wsRes = await request(app)
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Team Lab' });
    workspaceId = wsRes.body.data.id;

    const projRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Shared Paper', workspaceId });
    projectId = projRes.body.data.id;

    const docRes = await request(app)
      .get(`/api/v1/projects/${projectId}/documents/main`)
      .set('Authorization', `Bearer ${ownerToken}`);
    documentId = docRes.body.data.id;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await db.cleanup();
  });

  it('enforces invitation security: email binding, single-use, revocation, expiration, and RBAC', async () => {
    // Outsider cannot invite
    const unauthInvite = await request(app)
      .post(`/api/v1/projects/${projectId}/invites`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ email: 'editor-p18@texly.app', role: 'EDITOR' });
    expect(unauthInvite.status).toBe(404);

    // Owner invites editor
    const invRes = await request(app)
      .post(`/api/v1/projects/${projectId}/invites`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: 'editor-p18@texly.app', role: 'EDITOR' });
    expect(invRes.status).toBe(201);
    const inviteId = invRes.body.data.id as string;
    const sentEmail = mockEmailSender.sentEmails[mockEmailSender.sentEmails.length - 1]!;
    const rawToken = extractTokenFromEmail(sentEmail.text);

    // Wrong user email cannot accept -> 403
    const wrongUserAccept = await request(app)
      .post('/api/v1/projects/invites/accept')
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ token: rawToken });
    expect(wrongUserAccept.status).toBe(403);

    // Right user accepts -> 200
    const acceptRes = await request(app)
      .post('/api/v1/projects/invites/accept')
      .set('Authorization', `Bearer ${editorToken}`)
      .send({ token: rawToken });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.projectId).toBe(projectId);
    expect(acceptRes.body.data.role).toBe('EDITOR');

    // Accepting a project invite must NOT add the invitee to the owner's workspace
    const editorWsRes = await request(app)
      .get('/api/v1/workspaces')
      .set('Authorization', `Bearer ${editorToken}`);
    expect(editorWsRes.status).toBe(200);
    expect((editorWsRes.body.data as Array<{ id: string }>).some((w) => w.id === workspaceId)).toBe(
      false,
    );

    // Collaborator cannot create a new project inside the sharer's workspace
    const createInSharerWs = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${editorToken}`)
      .send({ name: 'Unauthorized Project', workspaceId });
    expect(createInSharerWs.status).toBe(403);

    // Defense-in-depth: even if a non-owner WorkspaceMember row exists on a personal workspace,
    // they cannot see the personal workspace or create projects in it
    const ownerPersonalWs = await db.db.client.workspace.create({
      data: {
        name: 'Owner Personal',
        slug: `owner-personal-${Date.now()}`,
        isPersonal: true,
        members: {
          create: [
            {
              userId: (
                await db.db.client.user.findUniqueOrThrow({
                  where: { email: 'owner-p18@texly.app' },
                })
              ).id,
              role: 'OWNER',
            },
            { userId: editorUserId, role: 'MEMBER' },
          ],
        },
      },
    });
    const editorPersonalWsRes = await request(app)
      .get('/api/v1/workspaces')
      .set('Authorization', `Bearer ${editorToken}`);
    expect(editorPersonalWsRes.status).toBe(200);
    expect(
      (editorPersonalWsRes.body.data as Array<{ id: string }>).some(
        (w) => w.id === ownerPersonalWs.id,
      ),
    ).toBe(false);

    const createInPersonalWs = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${editorToken}`)
      .send({ name: 'Unauthorized Personal Project', workspaceId: ownerPersonalWs.id });
    expect(createInPersonalWs.status).toBe(403);

    // Reusing same token fails -> 409
    const reuseRes = await request(app)
      .post('/api/v1/projects/invites/accept')
      .set('Authorization', `Bearer ${editorToken}`)
      .send({ token: rawToken });
    expect(reuseRes.status).toBe(409);

    // Revocation check
    const inv2Res = await request(app)
      .post(`/api/v1/projects/${projectId}/invites`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: 'outsider-p18@texly.app', role: 'VIEWER' });
    expect(inv2Res.status).toBe(201);
    const inv2Token = extractTokenFromEmail(
      mockEmailSender.sentEmails[mockEmailSender.sentEmails.length - 1]!.text,
    );

    const revokeRes = await request(app)
      .delete(`/api/v1/projects/${projectId}/invites/${inv2Res.body.data.id}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(revokeRes.status).toBe(200);

    const acceptRevoked = await request(app)
      .post('/api/v1/projects/invites/accept')
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ token: inv2Token });
    expect(acceptRevoked.status).toBe(409);

    // Expired check
    const inv3Res = await request(app)
      .post(`/api/v1/projects/${projectId}/invites`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: 'outsider-p18@texly.app', role: 'VIEWER' });
    const inv3Token = extractTokenFromEmail(
      mockEmailSender.sentEmails[mockEmailSender.sentEmails.length - 1]!.text,
    );
    await db.db.client.projectInvite.update({
      where: { id: inv3Res.body.data.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const acceptExpired = await request(app)
      .post('/api/v1/projects/invites/accept')
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ token: inv3Token });
    expect(acceptExpired.status).toBe(409);

    expect(inviteId).toBeTruthy();
  });

  it('tracks multi-user presence, blocks unauthorized rooms, handles concurrent save 409, and evicts removed members', async () => {
    const connectSocket = (token: string): Promise<ClientSocket> =>
      new Promise((resolve, reject) => {
        const s = Client(baseUrl, { auth: { token }, transports: ['websocket'] });
        s.on('connect', () => resolve(s));
        s.on('connect_error', reject);
      });

    const ownerSock = await connectSocket(ownerToken);
    const editorSock = await connectSocket(editorToken);
    const outsiderSock = await connectSocket(outsiderToken);

    try {
      // Outsider cannot join workspace or project
      const outsiderJoin = await new Promise<{ ok: boolean }>((resolve) => {
        outsiderSock.emit('project.join', { projectId }, (res: { ok: boolean }) => resolve(res));
      });
      expect(outsiderJoin.ok).toBe(false);

      // Owner & Editor join project -> presence state
      const statePromise = new Promise<{ users: Array<{ userId: string }> }>((resolve) => {
        ownerSock.once('presence:state', resolve);
      });
      await new Promise<void>((resolve) => {
        ownerSock.emit('project.join', { projectId }, () => resolve());
      });
      const state = await statePromise;
      expect(state.users.length).toBeGreaterThanOrEqual(1);

      const joinedPromise = new Promise<{ user: { userId: string } }>((resolve) => {
        ownerSock.once('presence:joined', resolve);
      });
      await new Promise<void>((resolve) => {
        editorSock.emit('project.join', { projectId }, () => resolve());
      });
      const joined = await joinedPromise;
      expect(joined.user.userId).toBe(editorUserId);

      // Concurrent edit conflict: both read rev 1; owner saves first -> rev 2; editor stale save -> 409
      const doc1 = await request(app)
        .get(`/api/v1/projects/${projectId}/documents/${documentId}`)
        .set('Authorization', `Bearer ${ownerToken}`);
      const rev1 = doc1.body.data.revision as number;
      const content1 = doc1.body.data.content as string;
      const content2 = `${content1}\n% Owner edit`;
      const hash2 = crypto.createHash('sha256').update(content2, 'utf8').digest('hex');

      const save1 = await request(app)
        .put(`/api/v1/projects/${projectId}/documents/${documentId}/content`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ baseRevision: rev1, content: content2, clientHash: hash2 });
      expect(save1.status).toBe(200);

      const staleContent = `${content1}\n% Stale editor edit`;
      const staleHash = crypto.createHash('sha256').update(staleContent, 'utf8').digest('hex');
      const save2 = await request(app)
        .put(`/api/v1/projects/${projectId}/documents/${documentId}/content`)
        .set('Authorization', `Bearer ${editorToken}`)
        .send({ baseRevision: rev1, content: staleContent, clientHash: staleHash });
      expect(save2.status).toBe(409);

      // Role downgrade to VIEWER blocks save
      const downgradeRes = await request(app)
        .patch(`/api/v1/projects/${projectId}/members/${editorUserId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ role: 'VIEWER' });
      expect(downgradeRes.status).toBe(200);

      const viewerSave = await request(app)
        .put(`/api/v1/projects/${projectId}/documents/${documentId}/content`)
        .set('Authorization', `Bearer ${editorToken}`)
        .send({ baseRevision: rev1 + 1, content: staleContent, clientHash: staleHash });
      expect(viewerSave.status).toBe(403);

      // Removing member evicts socket & revokes access
      const removedPromise = new Promise<{ userId: string }>((resolve) => {
        editorSock.once('workspace:member_removed', resolve);
      });
      const removeRes = await request(app)
        .delete(`/api/v1/projects/${projectId}/members/${editorUserId}`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(removeRes.status).toBe(200);

      const removedEv = await removedPromise;
      expect(removedEv.userId).toBe(editorUserId);

      const postRemoveGet = await request(app)
        .get(`/api/v1/projects/${projectId}`)
        .set('Authorization', `Bearer ${editorToken}`);
      expect(postRemoveGet.status).toBe(404);
    } finally {
      ownerSock.disconnect();
      editorSock.disconnect();
      outsiderSock.disconnect();
    }
  });
});
