'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, Loader2, LogOut, XCircle } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/route-guards';
import { acceptProjectInvite } from '@/lib/collaboration';
import { ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/providers/auth-provider';
import { Button } from '@/components/ui/button';

function AcceptInviteContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const { user, logout } = useAuth();

  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [message, setMessage] = useState('Accepting project invitation...');
  const [projectId, setProjectId] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Invitation token is missing.');
      return;
    }

    let cancelled = false;
    setStatus('loading');
    setErrorCode(null);
    acceptProjectInvite(token)
      .then((res) => {
        if (cancelled) return;
        setProjectId(res.projectId);
        setStatus('success');
        setMessage(`Invitation accepted (${res.role}). Redirecting to project...`);
        setTimeout(() => {
          router.push(`/workspace?projectId=${res.projectId}`);
        }, 800);
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus('error');
        if (err instanceof ApiClientError) {
          setErrorCode(err.code);
          setMessage(err.message);
        } else {
          setMessage('Failed to accept project invitation.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token, router]);

  const handleSwitchAccount = async () => {
    await logout();
    router.push(`/login?redirect=${encodeURIComponent(`/invites/accept?token=${token}`)}`);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#050505] p-4 text-zinc-100">
      <div className="w-full max-w-md space-y-4 rounded-xl border border-[#27272A] bg-[#111114] p-6 text-center shadow-2xl">
        {status === 'loading' && (
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#60A5FA]" />
        )}
        {status === 'success' && (
          <CheckCircle2 className="mx-auto h-8 w-8 text-[#60A5FA]" />
        )}
        {status === 'error' && <XCircle className="mx-auto h-8 w-8 text-red-400" />}

        <h1 className="text-base font-semibold text-white">Project Invitation</h1>
        {user?.email && (
          <p className="text-[11px] text-zinc-400">
            Signed in as <span className="font-mono text-zinc-200">{user.email}</span>
          </p>
        )}
        <p className="text-xs text-zinc-300">{message}</p>

        <div className="flex flex-wrap justify-center gap-2 pt-2">
          {projectId ? (
            <Button
              type="button"
              onClick={() => router.push(`/workspace?projectId=${projectId}`)}
              className="bg-[#2563EB] font-semibold text-[#F5F5F5] hover:bg-[#00C08A]"
            >
              Open Project
            </Button>
          ) : (
            <>
              {errorCode === 'FORBIDDEN' && (
                <Button
                  type="button"
                  onClick={() => void handleSwitchAccount()}
                  className="bg-[#2563EB] font-semibold text-[#F5F5F5] hover:bg-[#00C08A]"
                >
                  <LogOut className="mr-1.5 h-3.5 w-3.5" />
                  Switch Account
                </Button>
              )}
              <Link
                href="/dashboard"
                className="inline-flex h-8 items-center rounded-md border border-[#27272A] px-3 text-xs text-zinc-200 hover:bg-[#172554]/40"
              >
                Go to Dashboard
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AcceptInvitePage() {
  return (
    <ProtectedRoute>
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[#050505] text-xs text-zinc-400">
            Loading invitation...
          </div>
        }
      >
        <AcceptInviteContent />
      </Suspense>
    </ProtectedRoute>
  );
}
