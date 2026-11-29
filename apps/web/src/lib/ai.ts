import { apiClient } from './api-client';
import type {
  AcceptProposalResponseData,
  CreateAIMessageRequest,
  CreateAIMessageResponseData,
  ProposalDTO,
  RejectProposalResponseData,
} from '@texly/shared';

export interface AvailableAIModel {
  providerId: string;
  modelId: string;
  spec: string;
  displayName: string;
  contextWindow: number;
  maxOutputTokens: number;
  supportsStructuredOutput: boolean;
  supportsJsonMode: boolean;
  available: boolean;
  fallbackModel?: string | undefined;
}

export interface AIHealthStats {
  defaultProvider: string;
  defaultModel: string | null;
  fallbackModel: string | null;
  providers: Record<string, unknown>;
}

export type CreateDocumentProposalPayload = Omit<CreateAIMessageRequest, 'documentId'>;

export function fetchAvailableAIModels(): Promise<AvailableAIModel[]> {
  return apiClient.get<AvailableAIModel[]>('/ai/models');
}

export function fetchAIHealth(): Promise<AIHealthStats> {
  return apiClient.get<AIHealthStats>('/ai/health');
}

export function createDocumentProposal(
  projectId: string,
  documentId: string,
  payload: CreateDocumentProposalPayload,
): Promise<CreateAIMessageResponseData> {
  return apiClient.post<CreateAIMessageResponseData>(
    `/projects/${projectId}/documents/${documentId}/ai-proposals`,
    payload,
  );
}

export function listDocumentProposals(
  projectId: string,
  documentId: string,
  options?: { limit?: number | undefined; cursor?: string | undefined },
): Promise<ProposalDTO[]> {
  const params = new URLSearchParams();
  if (options?.limit) params.set('limit', String(options.limit));
  if (options?.cursor) params.set('cursor', options.cursor);
  const qs = params.toString();
  return apiClient.get<ProposalDTO[]>(
    `/projects/${projectId}/documents/${documentId}/ai-proposals${qs ? `?${qs}` : ''}`,
  );
}

export function getAIProposal(proposalId: string): Promise<ProposalDTO> {
  return apiClient.get<ProposalDTO>(`/ai/proposals/${proposalId}`);
}

export function acceptAIProposal(
  proposalId: string,
  expectedBaseRevision: number,
): Promise<AcceptProposalResponseData> {
  return apiClient.post<AcceptProposalResponseData>(`/ai/proposals/${proposalId}/accept`, {
    expectedBaseRevision,
  });
}

export function rejectAIProposal(proposalId: string): Promise<RejectProposalResponseData> {
  return apiClient.post<RejectProposalResponseData>(`/ai/proposals/${proposalId}/reject`);
}

export function cancelAIProposal(proposalId: string): Promise<{ cancelled: boolean }> {
  return apiClient.delete<{ cancelled: boolean }>(`/ai/proposals/${proposalId}`);
}
