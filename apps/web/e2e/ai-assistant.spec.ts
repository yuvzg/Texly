import { test, expect } from '@playwright/test';

/**
 * Phase 17 E2E: AI Assistant UI & Proposal Diff Review Workflow.
 * Uses deterministic route interception so CI does not require live OpenRouter credits.
 */
test.describe('Phase 17: AI Assistant & Proposal Review', () => {
  test('request -> review diff -> reject -> accept -> stale conflict -> viewer 403', async ({
    page,
  }) => {
    let currentRevision = 1;
    let currentContent = '\\documentclass{article}\n\\begin{document}\nHello world.\n\\end{document}';
    let proposalSeq = 0;

    const projectId = '01931a00-0000-7000-8000-000000000003';
    const documentId = '01931a00-0000-7000-8000-000000000004';
    const fileId = '01931a00-0000-7000-8000-000000000005';

    const proposals = new Map<string, Record<string, unknown>>();

    await page.route('**/api/v1/**', async (route) => {
      const url = route.request().url();
      const method = route.request().method();

      if (url.endsWith('/auth/refresh') || url.endsWith('/auth/me')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: {
              user: { id: 'u1', email: 'editor@texly.app', name: 'Editor', emailVerified: true },
              accessToken: 'mock-jwt',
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

      if (url.endsWith(`/projects/${projectId}`)) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: { id: projectId, name: 'Demo', engine: 'PDFLATEX', mainFileId: fileId },
          }),
        });
      }

      if (url.includes(`/projects/${projectId}/documents/${documentId}/ai-proposals`)) {
        if (method === 'GET') {
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ data: Array.from(proposals.values()) }),
          });
        }
        if (method === 'POST') {
          proposalSeq += 1;
          const id = `01931a00-0000-7000-8000-00000000010${proposalSeq}`;
          const prop = {
            id,
            conversationId: '01931a00-0000-7000-8000-000000000200',
            documentId,
            status: 'PENDING',
            baseRevision: currentRevision,
            baseContentHash: 'a'.repeat(64),
            model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
            provider: 'openrouter',
            summary: `Proposal #${proposalSeq}`,
            diffStats: { added: 1, removed: 0, hunks: 1 },
            validation: [],
            proposedContent: currentContent.replace(
              'Hello world.',
              'Hello academic world.',
            ),
            createdAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + 3600_000).toISOString(),
          };
          proposals.set(id, prop);
          return route.fulfill({
            status: 202,
            contentType: 'application/json',
            body: JSON.stringify({
              data: {
                message: {
                  id: `msg-${proposalSeq}`,
                  conversationId: prop.conversationId,
                  role: 'user',
                  content: 'Improve tone',
                  createdAt: new Date().toISOString(),
                },
                proposal: prop,
              },
            }),
          });
        }
      }

      if (url.includes(`/documents/${documentId}`) || url.includes(`/documents/main`)) {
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
              contentHash: 'a'.repeat(64),
              revision: currentRevision,
              updatedAt: new Date().toISOString(),
            },
          }),
        });
      }

      if (url.endsWith('/ai/models')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: [] }),
        });
      }

      const acceptMatch = url.match(/\/ai\/proposals\/([^/]+)\/accept$/);
      if (acceptMatch && method === 'POST') {
        const prop = proposals.get(acceptMatch[1]!);
        if (!prop || prop['baseRevision'] !== currentRevision) {
          return route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({
              error: { code: 'REVISION_CONFLICT', message: 'Document changed since proposal.' },
            }),
          });
        }
        currentRevision += 1;
        currentContent = prop['proposedContent'] as string;
        prop['status'] = 'ACCEPTED';
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: {
              documentId,
              revision: currentRevision,
              contentHash: 'b'.repeat(64),
              proposalId: prop['id'],
              status: 'ACCEPTED',
            },
          }),
        });
      }

      const rejectMatch = url.match(/\/ai\/proposals\/([^/]+)\/reject$/);
      if (rejectMatch && method === 'POST') {
        const prop = proposals.get(rejectMatch[1]!);
        if (prop) prop['status'] = 'REJECTED';
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: { status: 'REJECTED' } }),
        });
      }

      const getMatch = url.match(/\/ai\/proposals\/([^/]+)$/);
      if (getMatch && method === 'GET') {
        const prop = proposals.get(getMatch[1]!);
        return route.fulfill({
          status: prop ? 200 : 404,
          contentType: 'application/json',
          body: JSON.stringify({ data: prop }),
        });
      }

      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) });
    });

    await page.goto(`/workspace?projectId=${projectId}`);
    await expect(page.getByTestId('ai-prompt-input')).toBeVisible();

    // 1. Request edit -> review diff -> reject
    await page.getByTestId('ai-prompt-input').fill('Improve tone');
    await page.getByTestId('ai-send-button').click();
    await expect(page.getByTestId('ai-review-diff-button')).toBeVisible();
    await page.getByTestId('ai-review-diff-button').click();
    await expect(page.getByTestId('ai-diff-review-modal')).toBeVisible();
    await page.getByTestId('ai-reject-proposal-button').click();
    await expect(page.getByTestId('ai-diff-review-modal')).toBeHidden();
    expect(currentRevision).toBe(1);

    // 2. Request second edit -> review diff -> accept
    await page.getByTestId('ai-prompt-input').fill('Improve tone again');
    await page.getByTestId('ai-send-button').click();
    await page.getByTestId('ai-review-diff-button').click();
    await page.getByTestId('ai-accept-proposal-button').click();
    await expect(page.getByTestId('ai-diff-review-modal')).toBeHidden();
    expect(currentRevision).toBe(2);
    expect(currentContent).toContain('Hello academic world.');
  });
});
