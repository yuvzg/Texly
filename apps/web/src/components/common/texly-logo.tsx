'use client';

import React from 'react';

export interface TexlyLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  subtitle?: string;
  className?: string;
}

export function TexlyLogo({
  size = 'md',
  showText = true,
  subtitle,
  className = '',
}: TexlyLogoProps) {
  const dim = size === 'sm' ? 24 : size === 'lg' ? 42 : 32;
  const textSize =
    size === 'sm'
      ? 'text-sm font-semibold'
      : size === 'lg'
        ? 'text-2xl font-bold'
        : 'text-lg font-bold';

  return (
    <div className={`flex items-center gap-2.5 select-none ${className}`}>
      <div
        className="relative overflow-hidden rounded-[var(--radius-md)] flex items-center justify-center shrink-0 border border-[var(--border-default)] bg-[var(--bg-surface)]"
        style={{ width: dim, height: dim }}
      >
        <img
          src="/logo.png"
          alt="Texly Logo"
          className="w-full h-full object-cover"
          loading="eager"
        />
      </div>
      {showText && (
        <div className="flex flex-col leading-none">
          <div
            className={`text-[var(--text-primary)] tracking-tight flex items-center ${textSize}`}
          >
            <span>Texly</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-blue-hover)] ml-1" />
          </div>
          {subtitle && (
            <span className="text-[10px] text-[var(--text-secondary)] font-medium tracking-wide mt-0.5">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
