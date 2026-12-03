'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, FileImage, Loader2, AlertCircle } from 'lucide-react';
import { fetchProjectAssetBlob } from '@/lib/files';

export interface AssetPreviewProps {
  projectId: string;
  assetId: string;
  path: string;
  name: string;
  mimeType?: string | null | undefined;
}

export function AssetPreview({
  projectId,
  assetId,
  path,
  name,
  mimeType,
}: AssetPreviewProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const isImage = Boolean(mimeType?.startsWith('image/'));
  const latexSnippet = `\\includegraphics[width=0.8\\linewidth]{${path}}`;

  useEffect(() => {
    if (!isImage) {
      setObjectUrl(null);
      setError(null);
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;
    setIsLoading(true);
    setError(null);

    void fetchProjectAssetBlob(projectId, assetId)
      .then((blob) => {
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load image preview.');
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [projectId, assetId, isImage]);

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(latexSnippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div
      className="flex flex-col items-center justify-center h-full w-full p-6 bg-[#050505] text-zinc-200 overflow-auto gap-4"
      data-testid="asset-preview-panel"
    >
      <div className="max-w-2xl w-full rounded-xl border border-[#27272A] bg-[#111114] p-5 flex flex-col items-center gap-4 shadow-xl">
        <div className="w-full flex items-center justify-between gap-3 border-b border-[#27272A]/60 pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <FileImage className="h-4 w-4 text-[#60A5FA] shrink-0" />
            <span className="font-mono text-xs text-zinc-100 truncate">{path}</span>
          </div>
          <button
            type="button"
            onClick={() => void handleCopySnippet()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#172554] hover:bg-[#1D4ED8] text-[#60A5FA] border border-[#27272A] text-[11px] font-medium transition-colors shrink-0 cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy \\includegraphics'}
          </button>
        </div>

        {isImage ? (
          isLoading ? (
            <div className="py-12 flex items-center gap-2 text-xs text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin text-[#60A5FA]" />
              <span>Loading figure preview...</span>
            </div>
          ) : error ? (
            <div className="py-8 flex items-center gap-2 text-xs text-rose-400">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : objectUrl ? (
            <div className="w-full flex items-center justify-center bg-[#050505] rounded-lg border border-[#27272A]/50 p-3 max-h-[420px] overflow-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={objectUrl}
                alt={name}
                className="max-w-full max-h-[380px] object-contain rounded"
              />
            </div>
          ) : null
        ) : (
          <div className="py-10 text-center space-y-2">
            <FileImage className="h-10 w-10 text-[#60A5FA]/70 mx-auto" />
            <p className="text-xs text-zinc-300 font-medium">{name}</p>
            <p className="text-[11px] text-zinc-500">
              Binary asset ({mimeType || 'application/octet-stream'}) ready for LaTeX compilation.
            </p>
          </div>
        )}

        <div className="w-full rounded-md bg-[#050505] border border-[#27272A]/50 px-3 py-2 font-mono text-[11px] text-zinc-400 overflow-x-auto">
          {latexSnippet}
        </div>
      </div>
    </div>
  );
}
