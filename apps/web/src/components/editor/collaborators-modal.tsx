'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Loader2, Mail, RefreshCw, Shield, Trash2, UserPlus, Users, X } from 'lucide-react';
import type { ProjectInviteDTO, ProjectMemberDTO, ProjectRole } from '@texly/shared';
import {
  createProjectInvite,
  fetchProjectInvites,
  fetchProjectMembers,
  removeProjectMember,
  resendProjectInvite,
  revokeProjectInvite,
  updateProjectMemberRole,
} from '@/lib/collaboration';
import { ApiClientError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';

export interface CollaboratorsModalProps {
  isOpen: boolean;
  projectId: string;
  projectName: string;
  currentUserId?: string | undefined;
  currentUserRole?: ProjectRole | undefined;
  onClose: () => void;
}

export function CollaboratorsModal({
  isOpen,
  projectId,
  projectName,
  currentUserId,
  currentUserRole,
  onClose,
}: CollaboratorsModalProps) {
  const [members, setMembers] = useState<ProjectMemberDTO[]>([]);
  const [invites, setInvites] = useState<ProjectInviteDTO[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'EDITOR' | 'COMMENTER' | 'VIEWER'>('EDITOR');
  const [isInviting, setIsInviting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const isOwner = currentUserRole === 'OWNER';

  const loadData = useCallback(async () => {
    if (!projectId) return;
    setIsLoading(true);
    setError(null);
    try {
      const memberList = await fetchProjectMembers(projectId);
      setMembers(memberList);
      if (isOwner) {
        const inviteList = await fetchProjectInvites(projectId);
        setInvites(inviteList);
      } else {
        setInvites([]);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load collaborators.');
    } finally {
      setIsLoading(false);
    }
  }, [projectId, isOwner]);

  useEffect(() => {
    if (isOpen) {
      void loadData();
    }
  }, [isOpen, loadData]);

  if (!isOpen) return null;

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = inviteEmail.trim();
    if (!email || isInviting) return;
    setIsInviting(true);
    setError(null);
    try {
      const created = await createProjectInvite(projectId, { email, role: inviteRole });
      setInvites((prev) => [created, ...prev]);
      setInviteEmail('');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to send invitation.');
    } finally {
      setIsInviting(false);
    }
  };

  const handleRoleChange = async (userId: string, role: ProjectRole) => {
    setBusyId(userId);
    setError(null);
    try {
      const updated = await updateProjectMemberRole(projectId, userId, role);
      setMembers((prev) => prev.map((m) => (m.userId === userId ? updated : m)));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update role.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveMember = async (userId: string) => {
    setBusyId(userId);
    setError(null);
    try {
      await removeProjectMember(projectId, userId);
      setMembers((prev) => prev.filter((m) => m.userId !== userId));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to remove member.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResendInvite = async (inviteId: string) => {
    setBusyId(inviteId);
    setError(null);
    try {
      const updated = await resendProjectInvite(projectId, inviteId);
      setInvites((prev) => prev.map((inv) => (inv.id === inviteId ? updated : inv)));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to resend invitation.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    setBusyId(inviteId);
    setError(null);
    try {
      await revokeProjectInvite(projectId, inviteId);
      setInvites((prev) =>
        prev.map((inv) => (inv.id === inviteId ? { ...inv, status: 'REVOKED' } : inv)),
      );
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to revoke invitation.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Collaborators for ${projectName}`}
      data-testid="collaborators-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#003D30] bg-[#050807] text-zinc-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#003D30]/60 bg-[#0A120E] px-4 py-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#00D69A]" />
            <h2 className="text-sm font-semibold text-white">Share &ldquo;{projectName}&rdquo;</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close collaborators dialog"
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-4 text-xs">
          {error && (
            <div
              role="alert"
              data-testid="collaborators-error"
              className="rounded-md border border-red-800/60 bg-red-950/40 px-3 py-2 text-red-200"
            >
              {error}
            </div>
          )}

          {/* Invite Form (Owner only) */}
          {isOwner && (
            <form
              onSubmit={(e) => void handleInvite(e)}
              data-testid="invite-collaborator-form"
              className="space-y-2 rounded-lg border border-[#003D30]/60 bg-[#0A120E] p-3"
            >
              <div className="flex items-center gap-1.5 font-semibold text-[#00D69A]">
                <UserPlus className="h-3.5 w-3.5" />
                <span>Invite Collaborator</span>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="collaborator@example.com"
                  aria-label="Collaborator email"
                  data-testid="invite-email-input"
                  className="h-8 flex-1 rounded-md border border-[#003D30] bg-[#050807] px-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[#00D69A] focus:outline-none"
                />
                <select
                  value={inviteRole}
                  onChange={(e) =>
                    setInviteRole(e.target.value as 'EDITOR' | 'COMMENTER' | 'VIEWER')
                  }
                  aria-label="Invitation role"
                  data-testid="invite-role-select"
                  className="h-8 rounded-md border border-[#003D30] bg-[#050807] px-2 text-xs text-zinc-100 focus:border-[#00D69A] focus:outline-none"
                >
                  <option value="EDITOR">Editor</option>
                  <option value="COMMENTER">Commenter</option>
                  <option value="VIEWER">Viewer</option>
                </select>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isInviting || !inviteEmail.trim()}
                  data-testid="send-invite-button"
                  className="h-8 bg-[#00D69A] font-semibold text-[#050807] hover:bg-[#00C08A]"
                >
                  {isInviting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Send Invite'}
                </Button>
              </div>
            </form>
          )}

          {/* Members List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-zinc-300">Project Members ({members.length})</h3>
              {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00D69A]" />}
            </div>
            <div className="divide-y divide-[#003D30]/40 rounded-lg border border-[#003D30]/60 bg-[#070D0B]">
              {members.map((member) => {
                const isSelf = member.userId === currentUserId;
                return (
                  <div
                    key={member.userId}
                    data-testid={`member-row-${member.userId}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-medium text-zinc-100">
                        <span className="truncate">{member.name}</span>
                        {isSelf && (
                          <span className="rounded bg-[#003D30] px-1.5 py-0.5 text-[10px] text-[#00D69A]">
                            You
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11px] text-zinc-400">{member.email}</div>
                    </div>

                    <div className="flex items-center gap-2">
                      {isOwner && !isSelf ? (
                        <>
                          <select
                            aria-label={`Role for ${member.name}`}
                            value={member.role}
                            disabled={busyId === member.userId}
                            onChange={(e) =>
                              void handleRoleChange(member.userId, e.target.value as ProjectRole)
                            }
                            className="h-7 rounded border border-[#003D30] bg-[#050807] px-2 text-[11px] text-zinc-200"
                          >
                            <option value="OWNER">Owner</option>
                            <option value="EDITOR">Editor</option>
                            <option value="COMMENTER">Commenter</option>
                            <option value="VIEWER">Viewer</option>
                          </select>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`Remove ${member.name}`}
                            disabled={busyId === member.userId}
                            onClick={() => void handleRemoveMember(member.userId)}
                            className="h-7 w-7 p-0 text-red-400 hover:bg-red-950/50 hover:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#003D30] bg-[#0A120E] px-2 py-0.5 text-[10px] font-semibold text-zinc-300">
                          <Shield className="h-3 w-3 text-[#00D69A]" />
                          {member.role}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Invitations List (Owner only) */}
          {isOwner && invites.length > 0 && (
            <div className="space-y-2" data-testid="project-invites-list">
              <h3 className="font-semibold text-zinc-300">Invitations ({invites.length})</h3>
              <div className="divide-y divide-[#003D30]/40 rounded-lg border border-[#003D30]/60 bg-[#070D0B]">
                {invites.map((inv) => (
                  <div
                    key={inv.id}
                    data-testid={`invite-row-${inv.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-zinc-200">
                        <Mail className="h-3.5 w-3.5 text-[#00D69A]" />
                        <span className="truncate">{inv.email}</span>
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        {inv.role} &middot; {inv.status}
                      </div>
                    </div>
                    {inv.status === 'PENDING' && (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyId === inv.id}
                          onClick={() => void handleResendInvite(inv.id)}
                          className="h-6 border-[#003D30] bg-transparent px-2 text-[10px] text-zinc-300 hover:bg-[#003D30]/40"
                        >
                          <RefreshCw className="mr-1 h-3 w-3" />
                          Resend
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busyId === inv.id}
                          onClick={() => void handleRevokeInvite(inv.id)}
                          className="h-6 px-2 text-[10px] text-red-400 hover:bg-red-950/40"
                        >
                          Revoke
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
