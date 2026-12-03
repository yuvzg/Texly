'use client';

import React from 'react';
import Link from 'next/link';
import {
  Sparkles,
  Terminal,
  ShieldCheck,
  FileCode2,
  Cpu,
  Layers,
  ArrowRight,
  Users,
  FileImage,
  Lock,
  Database,
  Server,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TexlyLogo } from '@/components/common/texly-logo';
import { Reveal } from '@/components/common/reveal';

const TECH_STACK = [
  {
    name: 'Next.js',
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
        <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10c4.991 0 9.126-3.657 9.876-8.438L10.38 8.33v7.42h-1.6V6.75h1.85l9.497 12.11A9.96 9.96 0 0 0 22 12c0-5.523-4.477-10-10-10zm3.78 10.67-1.6-2.06V6.75h1.6v5.92z" />
      </svg>
    ),
  },
  {
    name: 'TypeScript',
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
        <path d="M3 3h18v18H3V3zm10.71 14.86c.5.98 1.51 1.73 3.09 1.73 1.6 0 2.8-.83 2.8-2.36 0-1.41-.81-2.04-2.25-2.66l-.42-.18c-.73-.31-1.04-.52-1.04-1.02 0-.41.31-.73.81-.73.48 0 .8.21 1.09.73l1.31-.87c-.55-.96-1.33-1.33-2.4-1.33-1.51 0-2.48.96-2.48 2.23 0 1.38.81 2.03 2.03 2.55l.42.18c.78.34 1.24.55 1.24 1.13 0 .48-.45.83-1.15.83-.83 0-1.31-.43-1.67-1.03l-1.38.8zm-3.17-5.61H12.5v-1.43H6.78v1.43h1.95v5.6h1.81v-5.6z" />
      </svg>
    ),
  },
  {
    name: 'PostgreSQL',
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
        <path d="M17.128 2.005c-1.412-.027-2.852.532-3.93 1.38a7.47 7.47 0 0 0-2.396-.365c-2.677 0-4.96 1.547-5.736 3.713-.425 1.186-.373 2.665.17 4.217.64 1.83 1.87 3.743 3.512 5.018.43.334.91.577 1.394.716-.082.933-.046 1.997.27 2.847.376 1.01 1.14 1.569 2.054 1.448.875-.116 1.466-.785 1.725-1.63.186-.608.22-1.316.165-1.972.735-.08 1.454-.338 2.062-.805 1.06-.814 1.68-2.084 1.818-3.44.084-.828.006-1.685-.163-2.463.75-.91 1.17-2.067 1.124-3.285-.063-1.676-.978-3.268-2.426-4.13a5.11 5.11 0 0 0-2.643-.649z" />
      </svg>
    ),
  },
  {
    name: 'Redis',
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
        <path d="M12 2 2 6.5 12 11l10-4.5L12 2zm0 11.2L2 8.7v3.6l10 4.5 10-4.5V8.7l-10 4.5zm0 4.5L2 13.2v3.6L12 21.3l10-4.5v-3.6l-10 4.5z" />
      </svg>
    ),
  },
  {
    name: 'Docker',
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
        <path d="M13 7h2.5v2.5H13V7zm-3.5 0H12v2.5H9.5V7zM6 7h2.5v2.5H6V7zm3.5 3.5H12V13H9.5v-2.5zm3.5 0h2.5V13H13v-2.5zm-7 0h2.5V13H6v-2.5zm14.37 1.38c-.47-.32-1.56-.44-2.4-.28-.14-.98-.78-1.84-1.56-2.41l-.31-.23-.23.31c-.46.63-.61 1.66-.42 2.46.12.5.36.93.69 1.26-.43.25-.96.4-1.51.4H2.3l-.08.45c-.26 1.56.11 3.12 1.03 4.38 1.07 1.46 2.82 2.22 5.06 2.22 4.35 0 7.77-1.99 9.48-5.6.64.02 2.02.04 2.75-1.32.05-.09.19-.36.26-.52l.09-.24-.52-.38z" />
      </svg>
    ),
  },
  {
    name: 'TeX Live',
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
        <path d="M4 5h16v2h-7v12h-2V7H4V5zm9.5 6h5v2h-3v2h2.5v2h-2.5v2h3v2h-5V11z" />
      </svg>
    ),
  },
  {
    name: 'OpenRouter',
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
        <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm3.8 13.8-3.8-2.2-3.8 2.2 1.4-4.2L6 8.8h4.5L12 4.5l1.5 4.3H18l-3.6 2.8 1.4 4.2z" />
      </svg>
    ),
  },
] as const;

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#050505] text-[#F5F5F5] flex flex-col relative overflow-hidden">
      {/* Navigation Header */}
      <header className="h-18 border-b border-[#27272A] px-6 sm:px-12 flex items-center justify-between z-20 backdrop-blur-md bg-[#050505]/75 sticky top-0 animate-texly-fade-down">
        <TexlyLogo size="md" subtitle="LaTeX Editor" />

        <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#A1A1AA]">
          <Link href="#features" className="hover:text-[#60A5FA] transition-colors">
            Features
          </Link>
          <Link href="#architecture" className="hover:text-[#60A5FA] transition-colors">
            Architecture
          </Link>
          <Link href="#security" className="hover:text-[#60A5FA] transition-colors">
            Security
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          <Link href="/login">
            <Button variant="ghost" size="sm" className="text-xs sm:text-sm">
              Sign In
            </Button>
          </Link>
          <Link href="/register">
            <Button size="sm" className="text-xs sm:text-sm">
              Get Started <ArrowRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          </Link>
        </div>
      </header>

      {/* Hero Section (Full Width) */}
      <main className="flex-1 w-full z-10">
        <section className="w-full px-6 sm:px-12 lg:px-16 xl:px-24 pt-12 sm:pt-20 pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 xl:gap-16 items-center text-left">
            {/* Left Column: Copy, CTAs, Tech Stack */}
            <div className="lg:col-span-6 flex flex-col items-start">
              {/* Pill Badge */}
              <div
                style={{ animationDelay: '60ms' }}
                className="animate-texly-fade-up inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#172554]/50 border border-[#27272A] text-[#60A5FA] text-xs font-semibold mb-6"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Collaborative LaTeX Architecture</span>
              </div>

              {/* Hero Headline */}
              <h1
                style={{ animationDelay: '140ms' }}
                className="animate-texly-fade-up text-4xl sm:text-5xl xl:text-6xl font-extrabold tracking-tight text-white leading-[1.12] font-heading"
              >
                Draft{' '}
                <span className="font-mono font-bold text-[#F5F5F5] tracking-normal px-2.5 py-0.5 rounded-xl bg-[#172554]/60 border border-[#27272A] text-3xl sm:text-4xl xl:text-5xl mx-0.5 align-middle">
                  LaTeX
                </span>{' '}
                with{' '}
                <span className="font-serif italic font-normal text-5xl sm:text-6xl xl:text-7xl text-[#60A5FA] pr-1">
                  Precision
                </span>{' '}
                &amp; Controlled AI
              </h1>

              <p
                style={{ animationDelay: '220ms' }}
                className="animate-texly-fade-up mt-6 text-base sm:text-lg text-[#A1A1AA] max-w-2xl leading-relaxed"
              >
                Texly brings isolated Docker sandboxing, deterministic TeX Live builds, and
                human-reviewed AI proposals into a sleek, dark emerald workspace built for teams.
              </p>

              {/* Action Buttons */}
              <div
                style={{ animationDelay: '300ms' }}
                className="animate-texly-fade-up mt-8 flex flex-wrap items-center gap-4 w-full sm:w-auto"
              >
                <Link href="/register" className="w-full sm:w-auto">
                  <Button
                    size="lg"
                    className="w-full sm:w-auto text-base flex items-center justify-center gap-2"
                  >
                    Start Writing <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/dashboard" className="w-full sm:w-auto">
                  <Button variant="outline" size="lg" className="w-full sm:w-auto text-base">
                    Open Dashboard
                  </Button>
                </Link>
              </div>

              {/* Tech Stack Icons */}
              <div
                style={{ animationDelay: '390ms' }}
                className="animate-texly-fade-up mt-10 pt-6 border-t border-[#27272A] w-full"
              >
                <span className="text-[11px] uppercase tracking-widest text-[#A1A1AA]/80 font-semibold block mb-3">
                  Powered by production infrastructure
                </span>
                <div className="flex flex-wrap items-center gap-2.5">
                  {TECH_STACK.map((tech) => (
                    <div
                      key={tech.name}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#111114] border border-[#27272A] text-xs text-[#CBD5E1] hover:border-[#2563EB] hover:text-[#60A5FA] transition-colors"
                    >
                      <span className="text-[#60A5FA]">{tech.icon}</span>
                      <span className="font-medium">{tech.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Column: Live Workspace + Editor Photo Backdrop */}
            <div
              style={{ animationDelay: '200ms' }}
              className="lg:col-span-6 animate-texly-fade-left relative space-y-4"
            >
              <div className="relative rounded-2xl overflow-hidden border border-[#27272A] h-44 sm:h-52 group">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="https://images.unsplash.com/photo-1619410283995-43d9134e7656?auto=format&fit=crop&w=1400&q=80"
                  alt="Dark code editor environment"
                  className="w-full h-full object-cover opacity-75 group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#050505] via-[#050505]/40 to-transparent" />
                <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs">
                  <span className="font-mono text-[#60A5FA] bg-[#050505]/80 px-2.5 py-1 rounded-md border border-[#27272A]">
                    TEXLY STUDIO · DARK EMERALD WORKSPACE
                  </span>
                  <span className="text-[#CBD5E1] font-mono hidden sm:inline">TeX Live 2024</span>
                </div>
              </div>

              <div className="animate-texly-float rounded-2xl bg-[#111114] border border-[#27272A] shadow-xl shadow-black/50 overflow-hidden">
                {/* Mock Window Header */}
                <div className="h-10 px-4 border-b border-[#27272A] bg-[#050505] flex items-center justify-between text-[11px] font-mono">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500/70" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]/80" />
                    <span className="ml-2 text-zinc-300">main.tex</span>
                    <span className="text-zinc-500">· Rev 14</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-[#172554] text-[#60A5FA] text-[10px]">
                      2 active
                    </span>
                    <span className="text-zinc-400">1.2s build</span>
                  </div>
                </div>

                {/* Split LaTeX Source + PDF Output */}
                <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#27272A]">
                  {/* Source Pane */}
                  <div className="p-4 font-mono text-[11px] leading-relaxed bg-[#050505]/80 space-y-1.5">
                    <div className="text-zinc-500">01 \documentclass&#123;article&#125;</div>
                    <div className="text-zinc-500">02 \usepackage&#123;graphicx, amsmath&#125;</div>
                    <div className="text-[#93C5FD]">03 \section&#123;Methodology&#125;</div>
                    <div className="text-zinc-300">04 We evaluate deterministic</div>
                    <div className="text-zinc-300">05 builds inside isolated sandboxes.</div>
                    <div className="px-1.5 py-0.5 rounded bg-[#172554]/50 border-l-2 border-[#2563EB] text-[#60A5FA]">
                      +06 \includegraphics&#123;fig1.png&#125;
                    </div>
                    <div className="pt-2">
                      <div className="p-2 rounded-lg bg-[#111114] border border-[#27272A] text-[10px] space-y-1">
                        <div className="flex items-center justify-between text-[#60A5FA] font-semibold">
                          <span>AI Proposal #42</span>
                          <span>+1 / -0</span>
                        </div>
                        <div className="text-zinc-400 font-sans">
                          Nemotron 3.5 Super VL · Awaiting review
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Rendered PDF Preview Pane */}
                  <div className="p-4 bg-[#18181C]/60 flex flex-col justify-between gap-3">
                    <div className="rounded-lg bg-white/95 text-zinc-900 p-4 shadow-inner space-y-2.5">
                      <div className="text-[11px] font-serif font-bold tracking-tight text-zinc-900">
                        1. Methodology
                      </div>
                      <div className="space-y-1">
                        <div className="h-1.5 w-full rounded bg-zinc-300" />
                        <div className="h-1.5 w-5/6 rounded bg-zinc-300" />
                        <div className="h-1.5 w-4/6 rounded bg-zinc-200" />
                      </div>
                      <div className="rounded border border-[#2563EB]/40 bg-[#172554]/40 p-2 flex items-center justify-center gap-2 text-[10px] font-mono text-[#93C5FD]">
                        <FileImage className="h-3.5 w-3.5 text-[#60A5FA]" />
                        <span>fig1.png (SHA-256)</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[10px] font-mono text-[#A1A1AA]">
                      <span className="text-[#60A5FA]">● SyncTeX Linked</span>
                      <span>PDF · Page 1 of 4</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Section (Full Width) */}
        <section
          id="features"
          className="w-full px-6 sm:px-12 lg:px-16 xl:px-24 py-20 border-t border-[#27272A] bg-[#0A0A0C]/70 text-left scroll-mt-20"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end mb-12">
            <Reveal direction="right" className="lg:col-span-7">
              <span className="text-xs font-semibold uppercase tracking-widest text-[#60A5FA]">
                Core Capabilities
              </span>
              <h2 className="mt-2 text-3xl sm:text-4xl font-bold text-white font-heading">
                Everything you need for production LaTeX
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[#A1A1AA] max-w-2xl">
                Built for solo researchers and multi-user teams who want deterministic builds
                without giving up control to opaque AI edits.
              </p>
            </Reveal>

            <Reveal direction="left" delayMs={100} className="lg:col-span-5">
              <div className="relative rounded-2xl overflow-hidden border border-[#27272A] h-44 group">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="https://images.unsplash.com/photo-1528901166007-3784c7dd3653?auto=format&fit=crop&w=1400&q=80"
                  alt="Engineering team collaborating on laptops"
                  className="w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#050505] via-[#050505]/30 to-transparent" />
                <span className="absolute bottom-3 left-4 text-[11px] font-mono text-[#60A5FA] bg-[#050505]/85 px-2.5 py-1 rounded border border-[#27272A]">
                  REAL-TIME TEAM COLLABORATION
                </span>
              </div>
            </Reveal>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            <Reveal direction="up" delayMs={0}>
              <div className="h-full p-6 rounded-2xl bg-[#111114] border border-[#27272A] hover:border-[#3F3F46] hover:-translate-y-0.5 transition-all group">
                <div className="h-10 w-10 rounded-xl bg-[#172554] text-[#60A5FA] flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                  <Terminal className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold text-white mb-2">Isolated Sandboxes</h3>
                <p className="text-sm text-[#A1A1AA] leading-relaxed">
                  Every compile executes in a dedicated, hardened container with read-only rootfs,
                  dropped capabilities, and strict CPU &amp; memory caps.
                </p>
              </div>
            </Reveal>

            <Reveal direction="up" delayMs={90}>
              <div className="h-full p-6 rounded-2xl bg-[#111114] border border-[#27272A] hover:border-[#3F3F46] hover:-translate-y-0.5 transition-all group">
                <div className="h-10 w-10 rounded-xl bg-[#172554] text-[#60A5FA] flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                  <Sparkles className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold text-white mb-2">Controlled AI Proposals</h3>
                <p className="text-sm text-[#A1A1AA] leading-relaxed">
                  AI suggests targeted LaTeX edits scoped to a selection, section, or full file with
                  visual diffs. Nothing touches your document until you accept.
                </p>
              </div>
            </Reveal>

            <Reveal direction="up" delayMs={180}>
              <div className="h-full p-6 rounded-2xl bg-[#111114] border border-[#27272A] hover:border-[#3F3F46] hover:-translate-y-0.5 transition-all group">
                <div className="h-10 w-10 rounded-xl bg-[#172554] text-[#60A5FA] flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                  <Users className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold text-white mb-2">Collaborative Workspaces</h3>
                <p className="text-sm text-[#A1A1AA] leading-relaxed">
                  Share projects with Owner, Editor, and Viewer roles, see live collaborator
                  presence, and stay synchronized with revision-aware conflict detection.
                </p>
              </div>
            </Reveal>

            <Reveal direction="up" delayMs={240}>
              <div className="h-full p-6 rounded-2xl bg-[#111114] border border-[#27272A] hover:border-[#3F3F46] hover:-translate-y-0.5 transition-all group">
                <div className="h-10 w-10 rounded-xl bg-[#172554] text-[#60A5FA] flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                  <FileCode2 className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold text-white mb-2">PDF &amp; SyncTeX Preview</h3>
                <p className="text-sm text-[#A1A1AA] leading-relaxed">
                  Switch between continuous scroll and single-page view, inspect compilation logs,
                  and jump directly between LaTeX source lines and PDF coordinates.
                </p>
              </div>
            </Reveal>

            <Reveal direction="up" delayMs={320}>
              <div className="h-full p-6 rounded-2xl bg-[#111114] border border-[#27272A] hover:border-[#3F3F46] hover:-translate-y-0.5 transition-all group">
                <div className="h-10 w-10 rounded-xl bg-[#172554] text-[#60A5FA] flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                  <FileImage className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold text-white mb-2">Figures &amp; Asset Pipeline</h3>
                <p className="text-sm text-[#A1A1AA] leading-relaxed">
                  Upload PNG, JPG, SVG, EPS, or PDF figures directly into your project tree, preview
                  them inline, and copy ready-to-use{' '}
                  <code className="text-[#60A5FA]">\includegraphics</code> snippets.
                </p>
              </div>
            </Reveal>

            <Reveal direction="up" delayMs={400}>
              <div className="h-full p-6 rounded-2xl bg-[#111114] border border-[#27272A] hover:border-[#3F3F46] hover:-translate-y-0.5 transition-all group">
                <div className="h-10 w-10 rounded-xl bg-[#172554] text-[#60A5FA] flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold text-white mb-2">Multi-Tenant Isolation</h3>
                <p className="text-sm text-[#A1A1AA] leading-relaxed">
                  Strict workspace boundaries, server-side authorization on every REST and Socket.IO
                  channel, and cryptographic SHA-256 asset verification.
                </p>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Architecture Section (Full Width) */}
        <section
          id="architecture"
          className="w-full px-6 sm:px-12 lg:px-16 xl:px-24 py-24 border-t border-[#27272A] bg-[#111114]/80 text-left scroll-mt-20"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 xl:gap-14 items-center">
            <Reveal direction="right" className="lg:col-span-5 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#172554]/60 border border-[#27272A] text-[#60A5FA] text-xs font-semibold">
                <Layers className="h-3.5 w-3.5" />
                <span>System Architecture</span>
              </div>
              <h2 className="text-3xl sm:text-4xl font-bold text-white font-heading">
                PostgreSQL-backed consistency with async sandboxed workers
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                Texly separates authoritative state from background execution. Every edit passes
                optimistic concurrency checks before incrementing monotonic document revisions.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="p-4 rounded-xl bg-[#050505] border border-[#27272A]">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#60A5FA] mb-1">
                    <Database className="h-4 w-4" /> PostgreSQL Source of Truth
                  </div>
                  <p className="text-xs text-[#A1A1AA] leading-relaxed">
                    Authoritative documents, revisions, memberships, and audit trails stored in
                    transactional PostgreSQL.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#050505] border border-[#27272A]">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#60A5FA] mb-1">
                    <Cpu className="h-4 w-4" /> Redis + BullMQ Workers
                  </div>
                  <p className="text-xs text-[#A1A1AA] leading-relaxed">
                    TeX Live builds and AI proposal jobs run asynchronously with heartbeats,
                    timeouts, and automatic reconciliation.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#050505] border border-[#27272A] sm:col-span-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#60A5FA] mb-1">
                    <Server className="h-4 w-4" /> Notification-Only Realtime (ADR-007)
                  </div>
                  <p className="text-xs text-[#A1A1AA] leading-relaxed">
                    Socket.IO broadcasts presence and document-change notifications across
                    authorized rooms while REST APIs handle all mutations.
                  </p>
                </div>
              </div>
            </Reveal>

            {/* Right Column: Infrastructure Photo + Architecture Diagram */}
            <Reveal direction="left" delayMs={120} className="lg:col-span-7 space-y-5">
              <div className="relative rounded-2xl overflow-hidden border border-[#27272A] h-48 sm:h-56 group">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=1400&q=80"
                  alt="Distributed server infrastructure and network racks"
                  className="w-full h-full object-cover opacity-75 group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#050505] via-[#050505]/35 to-transparent" />
                <span className="absolute bottom-3 left-4 text-[11px] font-mono text-[#60A5FA] bg-[#050505]/85 px-2.5 py-1 rounded border border-[#27272A]">
                  ASYNC QUEUES · REDIS + BULLMQ + S3
                </span>
              </div>

              <div className="rounded-2xl bg-[#050505] border border-[#27272A] p-5">
                <div className="text-[11px] font-mono text-[#60A5FA] mb-3 flex items-center justify-between">
                  <span>FIG 1. TEXLY EXECUTION PIPELINE</span>
                  <span className="text-[#A1A1AA]">ADR-007</span>
                </div>
                <svg
                  viewBox="0 0 520 300"
                  className="w-full h-auto"
                  role="img"
                  aria-label="Texly System Architecture Diagram"
                >
                  <defs>
                    <marker
                      id="arrowMint"
                      markerWidth="8"
                      markerHeight="8"
                      refX="6"
                      refY="3"
                      orient="auto"
                    >
                      <path d="M0,0 L0,6 L7,3 z" fill="#2563EB" />
                    </marker>
                  </defs>

                  {/* Client Box */}
                  <rect
                    x="16"
                    y="24"
                    width="136"
                    height="72"
                    rx="10"
                    fill="#111114"
                    stroke="#2563EB"
                    strokeOpacity="0.5"
                  />
                  <text
                    x="84"
                    y="52"
                    textAnchor="middle"
                    fill="#F5F5F5"
                    fontSize="12"
                    fontWeight="700"
                  >
                    Next.js Workspace
                  </text>
                  <text x="84" y="70" textAnchor="middle" fill="#A1A1AA" fontSize="10">
                    CodeMirror + PDF.js
                  </text>

                  {/* API Box */}
                  <rect
                    x="192"
                    y="24"
                    width="136"
                    height="72"
                    rx="10"
                    fill="#172554"
                    fillOpacity="0.65"
                    stroke="#2563EB"
                  />
                  <text
                    x="260"
                    y="52"
                    textAnchor="middle"
                    fill="#F5F5F5"
                    fontSize="12"
                    fontWeight="700"
                  >
                    REST API + RBAC
                  </text>
                  <text x="260" y="70" textAnchor="middle" fill="#93C5FD" fontSize="10">
                    Express + Socket.IO
                  </text>

                  {/* Postgres Box */}
                  <rect
                    x="368"
                    y="24"
                    width="136"
                    height="72"
                    rx="10"
                    fill="#111114"
                    stroke="#2563EB"
                    strokeOpacity="0.5"
                  />
                  <text
                    x="436"
                    y="52"
                    textAnchor="middle"
                    fill="#F5F5F5"
                    fontSize="12"
                    fontWeight="700"
                  >
                    PostgreSQL
                  </text>
                  <text x="436" y="70" textAnchor="middle" fill="#A1A1AA" fontSize="10">
                    Revisions &amp; Auth
                  </text>

                  {/* Redis / BullMQ */}
                  <rect
                    x="192"
                    y="132"
                    width="136"
                    height="54"
                    rx="10"
                    fill="#111114"
                    stroke="#2563EB"
                    strokeOpacity="0.45"
                  />
                  <text
                    x="260"
                    y="156"
                    textAnchor="middle"
                    fill="#F5F5F5"
                    fontSize="11"
                    fontWeight="700"
                  >
                    Redis &amp; BullMQ
                  </text>
                  <text x="260" y="172" textAnchor="middle" fill="#A1A1AA" fontSize="10">
                    Queues + Presence
                  </text>

                  {/* Docker Compile Sandbox */}
                  <rect
                    x="28"
                    y="216"
                    width="144"
                    height="64"
                    rx="10"
                    fill="#111114"
                    stroke="#2563EB"
                    strokeOpacity="0.5"
                  />
                  <text
                    x="100"
                    y="243"
                    textAnchor="middle"
                    fill="#2563EB"
                    fontSize="11"
                    fontWeight="700"
                  >
                    TeX Live Sandbox
                  </text>
                  <text x="100" y="260" textAnchor="middle" fill="#A1A1AA" fontSize="10">
                    --network=none Docker
                  </text>

                  {/* AI Worker */}
                  <rect
                    x="192"
                    y="216"
                    width="136"
                    height="64"
                    rx="10"
                    fill="#111114"
                    stroke="#2563EB"
                    strokeOpacity="0.5"
                  />
                  <text
                    x="260"
                    y="243"
                    textAnchor="middle"
                    fill="#2563EB"
                    fontSize="11"
                    fontWeight="700"
                  >
                    AI Proposal Worker
                  </text>
                  <text x="260" y="260" textAnchor="middle" fill="#A1A1AA" fontSize="10">
                    OpenRouter + Diffs
                  </text>

                  {/* Object Storage */}
                  <rect
                    x="348"
                    y="216"
                    width="156"
                    height="64"
                    rx="10"
                    fill="#111114"
                    stroke="#2563EB"
                    strokeOpacity="0.5"
                  />
                  <text
                    x="426"
                    y="243"
                    textAnchor="middle"
                    fill="#2563EB"
                    fontSize="11"
                    fontWeight="700"
                  >
                    S3 / Object Storage
                  </text>
                  <text x="426" y="260" textAnchor="middle" fill="#A1A1AA" fontSize="10">
                    PDFs, SyncTeX &amp; Figures
                  </text>

                  {/* Arrows */}
                  <line
                    x1="152"
                    y1="60"
                    x2="186"
                    y2="60"
                    stroke="#2563EB"
                    strokeWidth="1.5"
                    markerEnd="url(#arrowMint)"
                  />
                  <line
                    x1="328"
                    y1="60"
                    x2="362"
                    y2="60"
                    stroke="#2563EB"
                    strokeWidth="1.5"
                    markerEnd="url(#arrowMint)"
                  />
                  <line
                    x1="260"
                    y1="96"
                    x2="260"
                    y2="126"
                    stroke="#2563EB"
                    strokeWidth="1.5"
                    markerEnd="url(#arrowMint)"
                  />
                  <line
                    x1="218"
                    y1="186"
                    x2="132"
                    y2="212"
                    stroke="#2563EB"
                    strokeWidth="1.5"
                    markerEnd="url(#arrowMint)"
                  />
                  <line
                    x1="260"
                    y1="186"
                    x2="260"
                    y2="210"
                    stroke="#2563EB"
                    strokeWidth="1.5"
                    markerEnd="url(#arrowMint)"
                  />
                  <line
                    x1="302"
                    y1="186"
                    x2="392"
                    y2="212"
                    stroke="#2563EB"
                    strokeWidth="1.5"
                    markerEnd="url(#arrowMint)"
                  />
                </svg>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Security Section (Full Width) */}
        <section
          id="security"
          className="w-full px-6 sm:px-12 lg:px-16 xl:px-24 py-24 border-t border-[#27272A] bg-[#050505] text-left scroll-mt-20"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 xl:gap-14 items-center">
            {/* Left Column: Security Photo + Boundaries Diagram */}
            <Reveal
              direction="right"
              delayMs={120}
              className="lg:col-span-7 space-y-5 order-2 lg:order-1"
            >
              <div className="relative rounded-2xl overflow-hidden border border-[#27272A] h-48 sm:h-56 group">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="https://images.unsplash.com/photo-1563986768609-322da13575f3?auto=format&fit=crop&w=1400&q=80"
                  alt="Digital encryption and security lock"
                  className="w-full h-full object-cover opacity-75 group-hover:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#050505] via-[#050505]/35 to-transparent" />
                <span className="absolute bottom-3 left-4 text-[11px] font-mono text-[#60A5FA] bg-[#050505]/85 px-2.5 py-1 rounded border border-[#27272A]">
                  SANDBOXED CONTAINERS · ZERO-TRUST RBAC
                </span>
              </div>

              <div className="rounded-2xl bg-[#111114] border border-[#27272A] p-5">
                <div className="text-[11px] font-mono text-[#60A5FA] mb-3 flex items-center justify-between">
                  <span>FIG 2. DEFENSE-IN-DEPTH BOUNDARIES</span>
                  <span className="text-[#A1A1AA]">ZERO TRUST</span>
                </div>
                <svg
                  viewBox="0 0 480 260"
                  className="w-full h-auto"
                  role="img"
                  aria-label="Texly Security Boundaries Diagram"
                >
                  {/* Outer Ring: Auth & Origin */}
                  <rect
                    x="16"
                    y="16"
                    width="448"
                    height="228"
                    rx="16"
                    fill="#111114"
                    stroke="#2563EB"
                    strokeOpacity="0.35"
                    strokeDasharray="6 4"
                  />
                  <text x="32" y="38" fill="#2563EB" fontSize="11" fontWeight="700">
                    LAYER 1 · AUTHENTICATION &amp; ORIGIN VALIDATION
                  </text>
                  <text x="32" y="54" fill="#A1A1AA" fontSize="10">
                    HttpOnly refresh cookies · In-memory JWT · Strict CORS &amp; Origin checks
                  </text>

                  {/* Middle Ring: RBAC */}
                  <rect
                    x="36"
                    y="70"
                    width="408"
                    height="156"
                    rx="14"
                    fill="#050505"
                    stroke="#2563EB"
                    strokeOpacity="0.5"
                  />
                  <text x="52" y="92" fill="#F5F5F5" fontSize="11" fontWeight="700">
                    LAYER 2 · SERVER-SIDE WORKSPACE &amp; PROJECT RBAC
                  </text>
                  <text x="52" y="108" fill="#A1A1AA" fontSize="10">
                    Membership verified per REST call &amp; Socket.IO room · Read-only Viewers
                    enforced
                  </text>

                  {/* Inner Core: Sandbox */}
                  <rect
                    x="56"
                    y="124"
                    width="368"
                    height="84"
                    rx="12"
                    fill="#172554"
                    fillOpacity="0.55"
                    stroke="#2563EB"
                  />
                  <text
                    x="240"
                    y="152"
                    textAnchor="middle"
                    fill="#2563EB"
                    fontSize="12"
                    fontWeight="700"
                  >
                    LAYER 3 · HARDENED TEX &amp; ASSET SANDBOX
                  </text>
                  <text x="240" y="172" textAnchor="middle" fill="#F5F5F5" fontSize="10">
                    --network=none · --read-only · cap-drop=ALL · no --shell-escape
                  </text>
                  <text x="240" y="190" textAnchor="middle" fill="#93C5FD" fontSize="10">
                    SHA-256 asset hashing · Path traversal guards · Execution quotas
                  </text>
                </svg>
              </div>
            </Reveal>

            <Reveal direction="left" className="lg:col-span-5 space-y-5 order-1 lg:order-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#172554]/60 border border-[#27272A] text-[#60A5FA] text-xs font-semibold">
                <Lock className="h-3.5 w-3.5" />
                <span>Security Model</span>
              </div>
              <h2 className="text-3xl sm:text-4xl font-bold text-white font-heading">
                Untrusted LaTeX never runs with host privileges
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                LaTeX engines are full Turing-complete macro processors. Texly treats every build
                and client payload as untrusted by default.
              </p>

              <ul className="space-y-3.5 text-sm text-[#CBD5E1]">
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-[#60A5FA] mt-0.5 shrink-0" />
                  <span>
                    <strong className="text-white">Network-Isolated Compiles:</strong> Containers
                    run with <code className="text-[#60A5FA]">--network=none</code>, read-only root
                    filesystems, and strict PID/CPU/RAM limits.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-[#60A5FA] mt-0.5 shrink-0" />
                  <span>
                    <strong className="text-white">Zero Cross-Tenant Leakage:</strong> Every API
                    route and Socket.IO room subscription validates workspace and project membership
                    server-side.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-[#60A5FA] mt-0.5 shrink-0" />
                  <span>
                    <strong className="text-white">Human-Gated AI Edits:</strong> Proposals never
                    auto-write to your repository and validate base revisions before applying.
                  </span>
                </li>
              </ul>
            </Reveal>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#27272A] py-8 px-6 sm:px-12 text-xs text-[#A1A1AA] flex flex-col sm:flex-row items-center justify-between gap-4 z-10 bg-[#050505]/90">
        <div className="flex items-center gap-2">
          <TexlyLogo size="sm" showText={true} />
          <span className="text-[#A1A1AA]/60">© {new Date().getFullYear()} Texly Inc.</span>
        </div>
        <div className="flex items-center gap-6">
          <Link href="/dashboard" className="hover:text-[#60A5FA] transition-colors">
            Dashboard
          </Link>
          <Link href="/login" className="hover:text-[#60A5FA] transition-colors">
            Sign In
          </Link>
          <Link href="/register" className="hover:text-[#60A5FA] transition-colors">
            Register
          </Link>
        </div>
      </footer>
    </div>
  );
}
