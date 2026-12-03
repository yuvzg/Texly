import React from 'react';
import Link from 'next/link';
import { TexlyLogo } from '@/components/common/texly-logo';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#050505] p-4 sm:p-6 relative overflow-hidden">
      <div className="mb-6 z-10">
        <Link href="/" className="inline-block transition-opacity hover:opacity-90">
          <TexlyLogo size="lg" subtitle="Collaborative LaTeX Editor" />
        </Link>
      </div>

      <div className="w-full max-w-md rounded-2xl bg-[#111114] p-6 sm:p-8 shadow-xl shadow-black/40 border border-[#27272A] z-10 transition-colors">
        {children}
      </div>

      <div className="mt-8 text-center text-xs text-[#A1A1AA]/60 z-10">
        © {new Date().getFullYear()} Texly Inc. All rights reserved.
      </div>
    </div>
  );
}
