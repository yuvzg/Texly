'use client';

import React, { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

export type RevealDirection = 'up' | 'left' | 'right' | 'scale';

export interface RevealProps {
  children: React.ReactNode;
  direction?: RevealDirection;
  delayMs?: number;
  className?: string;
}

const DIRECTION_CLASSES: Record<RevealDirection, { hidden: string; visible: string }> = {
  up: {
    hidden: 'opacity-0 translate-y-8 blur-[3px]',
    visible: 'opacity-100 translate-y-0 blur-0',
  },
  left: {
    hidden: 'opacity-0 translate-x-10 blur-[3px]',
    visible: 'opacity-100 translate-x-0 blur-0',
  },
  right: {
    hidden: 'opacity-0 -translate-x-10 blur-[3px]',
    visible: 'opacity-100 translate-x-0 blur-0',
  },
  scale: {
    hidden: 'opacity-0 scale-95 blur-[3px]',
    visible: 'opacity-100 scale-100 blur-0',
  },
};

export function Reveal({
  children,
  direction = 'up',
  delayMs = 0,
  className,
}: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const styles = DIRECTION_CLASSES[direction];

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={cn(
        'transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform',
        isVisible ? styles.visible : styles.hidden,
        className,
      )}
    >
      {children}
    </div>
  );
}
