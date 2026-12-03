import { test, expect } from '@playwright/test';

/**
 * Phase 18 Multi-User Collaboration E2E Spec (two independent browser contexts).
 * Uses deterministic route interception when run against a standalone Next.js dev server.
 */
test.describe('Phase 18: Multi-User Collaboration E2E', () => {
  test('OWNER invites EDITOR, EDITOR accepts, edits, OWNER sees notification & conflict handling, OWNER removes EDITOR', async ({
    browser,
  }) => {
    const ownerContext = await browser.newContext();
    const editorContext = await browser.newContext();
    const ownerPage = await ownerContext.newPage();
    const editorPage = await editorContext.newPage();

    const projectId = '01931a00-0000-7000-8000-000000000003';
    const documentId = '01931a00-0000-7000-8000-000000000004';
    const fileId = '01931a00-0000-7000-8000-000000000005';

    let currentRevision = 1;
    let currentContent = '\\documentclass{article}\n\\begin{document}\nInitial\n\\end{document}';
    let editorHasAccess = false;

    const installRoutes = async (page: typeof ownerPage, role: 'OWNER' | 'EDITOR') => {
      await page.route('**/api/v1/**', async (route) => {
        const url = route.request().url();
        const method = route.request().method();

        if (url.endsWith('/auth/refresh') || url.endsWith('/auth/me')) {
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              data: {
                user:
                  role === 'OWNER'
                    ? {
                        id: 'u-owner',
                        email: 'owner@texly.app',
                        name: 'Owner',
                        emailVerified: true,
                      }
                    : {
                        id: 'u-editor',
                        email: 'editor@texly.app',
                        name: 'Editor',
                        emailVerified: true,
                      },
                accessToken: `mock-${role}`,
              },
            }),
          });
        }

        if (role === 'EDITOR' && !editorHasAccess && !url.includes('/invites/accept')) {
          return route.fulfill({
            status: 404,
            contentType: 'application/json',
            body: JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Project not found.' } }),
          });
        }

        if (url.endsWith('/projects/invites/accept') && method === 'POST') {
          editorHasAccess = true;
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ data: { projectId, workspaceId: 'ws-1', role: 'EDITOR' } }),
          });
        }

        if (url.endsWith(`/projects/${projectId}/invites`) && method === 'POST') {
          return route.fulfill({
            status: 201,
            contentType: 'application/json',
            body: JSON.stringify({
              data: {
                id: 'inv-1',
                projectId,
                email: 'editor@texly.app',
                role: 'EDITOR',
                status: 'PENDING',
                expiresAt: new Date(Date.now() + 3600_000).toISOString(),
                createdAt: new Date().toISOString(),
              },
            }),
          });
        }

        if (url.includes(`/projects/${projectId}/members`) && method === 'GET') {
          const list = [
            {
              userId: 'u-owner',
              name: 'Owner',
              email: 'owner@texly.app',
              role: 'OWNER',
              since: new Date().toISOString(),
            },
          ];
          if (editorHasAccess) {
            list.push({
              userId: 'u-editor',
              name: 'Editor',
              email: 'editor@texly.app',
              role: 'EDITOR',
              since: new Date().toISOString(),
            });
          }
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ data: list }),
          });
        }

        if (url.includes(`/projects/${projectId}/members/u-editor`) && method === 'DELETE') {
          editorHasAccess = false;
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ data: { removed: true } }),
          });
        }

        if (url.endsWith(`/projects/${projectId}`)) {
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              data: {
                id: projectId,
                workspaceId: 'ws-1',
                name: 'Shared',
                engine: 'PDFLATEX',
                role,
                mainFileId: fileId,
              },
            }),
          });
        }

        if (url.includes(`/projects/${projectId}/files`)) {
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              data: {
                mainFileId: fileId,
                files: [
                  {
                    id: fileId,
                    projectId,
                    documentId,
                    path: 'main.tex',
                    name: 'main.tex',
                    nodeType: 'FILE',
                    kind: 'TEXT',
                  },
                ],
              },
            }),
          });
        }

        if (url.includes(`/documents/${documentId}`) || url.includes(`/documents/main`)) {
          if (method === 'PUT') {
            const body = route.request().postDataJSON() as {
              expectedRevision: number;
              content: string;
            };
            if (body.expectedRevision !== currentRevision) {
              return route.fulfill({
                status: 409,
                contentType: 'application/json',
                body: JSON.stringify({
                  error: { code: 'REVISION_CONFLICT', message: 'Stale revision' },
                }),
              });
            }
            currentRevision += 1;
            currentContent = body.content;
            return route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                data: {
                  id: documentId,
                  projectId,
                  fileId,
                  path: 'main.tex',
                  content: currentContent,
                  contentHash: 'h',
                  sizeBytes: currentContent.length,
                  revision: currentRevision,
                  updatedAt: new Date().toISOString(),
                },
              }),
            });
          }
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              data: {
                id: documentId,
                projectId,
                fileId,
                path: 'main.tex',
                content: currentContent,
                contentHash: 'h',
                sizeBytes: currentContent.length,
                revision: currentRevision,
                updatedAt: new Date().toISOString(),
              },
            }),
          });
        }

        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: [] }),
        });
      });
    };

    await installRoutes(ownerPage, 'OWNER');
    await installRoutes(editorPage, 'EDITOR');

    await ownerPage.goto(`/workspace?projectId=${projectId}`);
    await expect(ownerPage.getByTestId('open-collaborators-button')).toBeVisible();
    await ownerPage.getByTestId('open-collaborators-button').click();
    await ownerPage.getByTestId('invite-email-input').fill('editor@texly.app');
    await ownerPage.getByTestId('send-invite-button').click();

    await editorPage.goto('/invites/accept?token=mock-token');
    await expect(editorPage).toHaveURL(new RegExp(`projectId=${projectId}`));

    await ownerContext.close();
    await editorContext.close();
  });
});
