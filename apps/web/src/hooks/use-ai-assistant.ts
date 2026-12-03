'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import type {
  AIMode,
  AIProposalUpdatedEvent,
  AIScope,
  DocumentDTO,
  ProposalDTO,
} from '@texly/shared';
import { ApiClientError } from '@/lib/api-client';
import {
  acceptAIProposal,
  cancelAIProposal,
  createDocumentProposal,
  fetchAvailableAIModels,
  getAIProposal,
  listDocumentProposals,
  rejectAIProposal,
  type AvailableAIModel,
} from '@/lib/ai';
import { socketClient } from '@/lib/socket-client';
import type { SaveStatus } from './use-document-autosave';

export type AIDocumentRef =
  | DocumentDTO
  | {
      id: string;
      path: string;
      revision: number;
      content?: string | undefined;
    };

export interface UseAIAssistantOptions {
  projectId?: string | undefined;
  document?: AIDocumentRef | null | undefined;
  saveStatus?: SaveStatus | undefined;
  onFlushSave?: (() => Promise<void>) | undefined;
  onReloadDocument?: (() => Promise<void>) | undefined;
}

export interface SubmitAIRequestInput {
  content: string;
  mode?: AIMode | undefined;
  scope?: AIScope | undefined;
  model?: string | undefined;
  includeCompileErrors?: boolean | undefined;
  supersede?: boolean | undefined;
}

function formatAIError(err: unknown, fallback: string): string {
  if (err instanceof ApiClientError) {
    if (err.status === 429) {
      return err.message || 'AI rate limit or daily quota reached. Please try again later.';
    }
    if (err.status === 403) {
      return err.message || 'You do not have permission to modify AI proposals in this project.';
    }
    if (err.status === 409) {
      return err.message;
    }
    return err.message || fallback;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export function useAIAssistant({
  projectId,
  document,
  saveStatus,
  onFlushSave,
  onReloadDocument,
}: UseAIAssistantOptions) {
  const [models, setModels] = useState<AvailableAIModel[]>([]);
  const [proposals, setProposals] = useState<ProposalDTO[]>([]);
  const [activeProposal, setActiveProposal] = useState<ProposalDTO | null>(null);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [isLoadingProposals, setIsLoadingProposals] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  // Cache authoritative document content keyed by `${documentId}:${revision}`
  const baseSnapshotsRef = useRef<Map<string, string>>(new Map());
  const submitLockRef = useRef(false);
  const resolveLockRef = useRef(false);

  const documentId = document?.id;

  useEffect(() => {
    if (document?.id && typeof document.revision === 'number' && typeof document.content === 'string') {
      baseSnapshotsRef.current.set(`${document.id}:${document.revision}`, document.content);
    }
  }, [document?.id, document?.revision, document?.content]);

  const getBaseContentForProposal = useCallback(
    (proposal: ProposalDTO): string | null => {
      const cached = baseSnapshotsRef.current.get(
        `${proposal.documentId}:${proposal.baseRevision}`,
      );
      if (cached !== undefined) {
        return cached;
      }
      if (
        document?.id === proposal.documentId &&
        document.revision === proposal.baseRevision &&
        typeof document.content === 'string'
      ) {
        return document.content;
      }
      return null;
    },
    [document?.id, document?.revision, document?.content],
  );

  // Load available models once when projectId is present
  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    setIsLoadingModels(true);

    fetchAvailableAIModels()
      .then((list) => {
        if (!cancelled) {
          setModels(list);
        }
      })
      .catch(() => {
        // Keep existing fallback UI list if models endpoint is temporarily unavailable
      })
      .finally(() => {
        if (!cancelled) setIsLoadingModels(false);
      });

    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const refreshProposals = useCallback(
    async (selectProposalId?: string) => {
      if (!projectId || !documentId) return;
      setIsLoadingProposals(true);
      try {
        const list = await listDocumentProposals(projectId, documentId, { limit: 25 });
        setProposals(list);

        const targetId = selectProposalId ?? activeProposal?.id;
        if (targetId) {
          const full = await getAIProposal(targetId);
          setActiveProposal(full);
        } else {
          const active = list.find(
            (p) => p.status === 'QUEUED' || p.status === 'GENERATING' || p.status === 'PENDING',
          );
          if (active) {
            const full = await getAIProposal(active.id);
            setActiveProposal(full);
          }
        }
      } catch (err) {
        setError(formatAIError(err, 'Failed to load AI proposals.'));
      } finally {
        setIsLoadingProposals(false);
      }
    },
    [projectId, documentId, activeProposal?.id],
  );

  // Initial load + reset when switching documents
  useEffect(() => {
    setActiveProposal(null);
    setProposals([]);
    setError(null);
    setConflictWarning(null);
    setSuccessNotice(null);
    if (projectId && documentId) {
      void refreshProposals();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, documentId]);

  // Socket.IO notification subscription (notification-only, REST is authoritative)
  useEffect(() => {
    if (!projectId || !documentId) return;

    const unsubscribeProposal = socketClient.onAIProposalUpdated(
      (event: AIProposalUpdatedEvent) => {
        if (event.projectId !== projectId || event.documentId !== documentId) return;
        void refreshProposals(event.proposalId);
      },
    );

    const unsubscribeStatus = socketClient.subscribeStatus((status) => {
      if (status === 'connected') {
        void refreshProposals();
      }
    });

    return () => {
      unsubscribeProposal();
      unsubscribeStatus();
    };
  }, [projectId, documentId, refreshProposals]);

  // Polling fallback while a proposal is QUEUED or GENERATING
  useEffect(() => {
    if (
      !activeProposal ||
      (activeProposal.status !== 'QUEUED' && activeProposal.status !== 'GENERATING')
    ) {
      return;
    }

    const timer = setInterval(() => {
      void refreshProposals(activeProposal.id);
    }, 2000);

    return () => clearInterval(timer);
  }, [activeProposal, refreshProposals]);

  const openProposal = useCallback(async (proposalId: string) => {
    setError(null);
    setConflictWarning(null);
    try {
      const full = await getAIProposal(proposalId);
      setActiveProposal(full);
    } catch (err) {
      setError(formatAIError(err, 'Failed to load proposal details.'));
    }
  }, []);

  const submitRequest = useCallback(
    async (input: SubmitAIRequestInput): Promise<ProposalDTO | null> => {
      const trimmed = input.content.trim();
      if (!trimmed) {
        setError('Please enter an instruction for the AI assistant.');
        return null;
      }
      if (!projectId || !documentId || !document) {
        setError('Open a document before requesting AI edits.');
        return null;
      }
      if (submitLockRef.current || isSubmitting) {
        return null;
      }

      submitLockRef.current = true;
      setIsSubmitting(true);
      setError(null);
      setConflictWarning(null);
      setSuccessNotice(null);

      try {
        // Explicitly flush unsaved local changes before proposal generation
        if (saveStatus === 'DIRTY' || saveStatus === 'SAVING') {
          if (onFlushSave) {
            await onFlushSave();
          } else {
            throw new Error('Please save your local changes before requesting an AI edit.');
          }
        }

        const baseRevision = document.revision;
        if (typeof document.content === 'string') {
          baseSnapshotsRef.current.set(`${document.id}:${baseRevision}`, document.content);
        }

        const res = await createDocumentProposal(projectId, documentId, {
          content: trimmed,
          mode: input.mode ?? 'edit',
          baseRevision,
          scope: input.scope ?? { kind: 'file' },
          model: input.model ?? 'openrouter:nvidia/nemotron-3.5-super-vl:free',
          reasoningEffort: 'medium',
          include: {
            compileErrors: input.includeCompileErrors ?? false,
            attachments: [],
            supersede: input.supersede ?? false,
          },
        });

        setActiveProposal(res.proposal);
        setProposals((prev) => [
          res.proposal,
          ...prev.filter((p) => p.id !== res.proposal.id),
        ]);
        return res.proposal;
      } catch (err) {
        setError(formatAIError(err, 'Failed to create AI proposal.'));
        return null;
      } finally {
        submitLockRef.current = false;
        setIsSubmitting(false);
      }
    },
    [projectId, documentId, document, isSubmitting, saveStatus, onFlushSave],
  );

  const cancelProposal = useCallback(
    async (proposalId: string): Promise<boolean> => {
      if (resolveLockRef.current) return false;
      resolveLockRef.current = true;
      setIsResolving(true);
      setError(null);
      try {
        await cancelAIProposal(proposalId);
        await refreshProposals(proposalId);
        return true;
      } catch (err) {
        setError(formatAIError(err, 'Failed to cancel proposal.'));
        return false;
      } finally {
        resolveLockRef.current = false;
        setIsResolving(false);
      }
    },
    [refreshProposals],
  );

  const acceptProposal = useCallback(
    async (proposal: ProposalDTO): Promise<boolean> => {
      if (resolveLockRef.current || isResolving) return false;
      resolveLockRef.current = true;
      setIsResolving(true);
      setError(null);
      setConflictWarning(null);
      setSuccessNotice(null);

      try {
        if (saveStatus === 'DIRTY' || saveStatus === 'SAVING') {
          setConflictWarning(
            'You have unsaved local changes in the editor. Save or discard them before accepting a proposal.',
          );
          return false;
        }

        await acceptAIProposal(proposal.id, proposal.baseRevision);
        if (onReloadDocument) {
          await onReloadDocument();
        }
        await refreshProposals(proposal.id);
        setSuccessNotice('Proposal accepted and applied to document.');
        return true;
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 409) {
          setConflictWarning(
            err.message ||
              'This proposal is stale because the document was modified. Refresh the document and generate a new proposal.',
          );
        } else {
          setError(formatAIError(err, 'Failed to accept AI proposal.'));
        }
        return false;
      } finally {
        resolveLockRef.current = false;
        setIsResolving(false);
      }
    },
    [isResolving, saveStatus, onReloadDocument, refreshProposals],
  );

  const rejectProposal = useCallback(
    async (proposalId: string): Promise<boolean> => {
      if (resolveLockRef.current || isResolving) return false;
      resolveLockRef.current = true;
      setIsResolving(true);
      setError(null);
      setConflictWarning(null);
      setSuccessNotice(null);

      try {
        await rejectAIProposal(proposalId);
        await refreshProposals();
        setActiveProposal((prev) => (prev?.id === proposalId ? null : prev));
        setSuccessNotice('Proposal rejected. Document remains unchanged.');
        return true;
      } catch (err) {
        setError(formatAIError(err, 'Failed to reject AI proposal.'));
        return false;
      } finally {
        resolveLockRef.current = false;
        setIsResolving(false);
      }
    },
    [isResolving, refreshProposals],
  );

  return {
    models,
    proposals,
    activeProposal,
    isLoadingModels,
    isLoadingProposals,
    isSubmitting,
    isResolving,
    error,
    conflictWarning,
    successNotice,
    setError,
    setConflictWarning,
    setSuccessNotice,
    setActiveProposal,
    getBaseContentForProposal,
    refreshProposals,
    openProposal,
    submitRequest,
    cancelProposal,
    acceptProposal,
    rejectProposal,
  };
}
