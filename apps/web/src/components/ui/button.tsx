import * as React from 'react';
import { cn } from '@/lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link';
  size?: 'default' | 'sm' | 'lg' | 'icon';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', size = 'default', ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center rounded-[var(--radius-md)] text-sm font-medium transition-[background-color,border-color,color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-main)] disabled:pointer-events-none disabled:opacity-50 cursor-pointer select-none active:scale-[0.98]',
          variant === 'default' &&
            'bg-[var(--accent-blue)] text-[var(--text-primary)] font-medium hover:bg-[var(--accent-blue-hover)] border border-transparent',
          variant === 'outline' &&
            'border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]',
          variant === 'secondary' &&
            'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)]',
          variant === 'ghost' &&
            'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]',
          variant === 'destructive' &&
            'bg-[#3b1216] text-[var(--status-error)] border border-[#5c1c22] hover:bg-[#4d181e]',
          variant === 'link' &&
            'text-[var(--accent-blue-hover)] underline-offset-4 hover:underline p-0 h-auto',
          size === 'default' && 'h-9 min-h-[36px] px-4 py-2',
          size === 'sm' && 'h-7 min-h-[28px] px-2.5 text-xs',
          size === 'lg' && 'h-10 min-h-[40px] px-6 text-sm font-medium',
          size === 'icon' && 'h-9 w-9 min-h-[36px] min-w-[36px] p-0',
          className,
        )}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';
