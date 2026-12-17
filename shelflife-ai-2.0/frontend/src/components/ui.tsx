import { motion } from 'framer-motion';
import { AlertCircle, Inbox, Loader2, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { cx } from '../lib/format';

export function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return <Loader2 className={cx('animate-spin', className)} aria-hidden="true" />;
}

export function PageLoader({ label = 'Loading live data…' }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 text-center">
      <div className="relative flex h-14 w-14 items-center justify-center">
        <span className="absolute inset-0 rounded-2xl bg-forest-100" />
        <motion.span
          className="absolute inset-0 rounded-2xl border-2 border-forest-600 border-t-transparent"
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 0.9, ease: 'linear' }}
        />
        <span className="relative h-2.5 w-2.5 rounded-full bg-forest-700" />
      </div>
      <p className="text-sm font-medium text-muted">{label}</p>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton', className)} />;
}

export function ErrorPanel({ message, onRetry, className }: { message: string; onRetry?: () => void; className?: string }) {
  return (
    <div className={cx('flex flex-col items-center justify-center gap-3 rounded-2xl border border-red-100 bg-red-50/60 px-6 py-10 text-center', className)} role="alert">
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-100 text-red-600">
        <AlertCircle className="h-5 w-5" />
      </span>
      <div>
        <p className="font-display text-sm font-bold text-ink">We could not load this view</p>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted">{message}</p>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-secondary mt-1">
          <RefreshCw className="h-4 w-4" /> Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon, title, description, action, className }: { icon?: ReactNode; title: string; description: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-forest-900/15 bg-forest-50/40 px-6 py-10 text-center', className)}>
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-forest-600 shadow-soft">
        {icon ?? <Inbox className="h-5 w-5" />}
      </span>
      <div>
        <p className="font-display text-sm font-bold text-ink">{title}</p>
        <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted">{description}</p>
      </div>
      {action}
    </div>
  );
}

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  children?: ReactNode;
}

export function PageHeader({ eyebrow, title, description, actions, children }: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-8 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-2 text-forest-600">{eyebrow}</p>}
        <h1 className="font-display text-[1.75rem] font-extrabold leading-tight tracking-[-0.035em] text-forest-950 sm:text-[2.15rem]">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted sm:text-[0.95rem]">{description}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

export function Disclaimer({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'amber'; className?: string }) {
  return (
    <p
      className={cx(
        'flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs leading-relaxed',
        tone === 'amber' ? 'bg-amber-50 text-amber-900' : 'bg-forest-50/80 text-forest-800/80',
        className,
      )}
    >
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
