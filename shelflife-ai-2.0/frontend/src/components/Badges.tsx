import type { ReactNode } from 'react';
import { cx, PATHWAY_STYLES, RISK_STYLES, statusStyle } from '../lib/format';
import type { Pathway, RiskLevel } from '../lib/types';

export function RiskBadge({ level, score, className }: { level: RiskLevel; score?: number; className?: string }) {
  const style = RISK_STYLES[level] ?? RISK_STYLES.Medium;
  return (
    <span className={cx('chip border', style.bg, style.text, style.border, className)}>
      <span className={cx('h-1.5 w-1.5 rounded-full', style.dot)} />
      {level}
      {score !== undefined && <span className="font-bold tabular-nums opacity-80">{Math.round(score)}</span>}
    </span>
  );
}

export function PathwayBadge({ pathway, label, className }: { pathway: Pathway; label?: string; className?: string }) {
  const style = PATHWAY_STYLES[pathway] ?? PATHWAY_STYLES.HUMAN_REVIEW;
  return (
    <span className={cx('chip border', style.bg, style.text, style.border, className)}>
      <span className={cx('h-1.5 w-1.5 rounded-full', style.dot)} />
      {label ?? style.label}
    </span>
  );
}

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return <span className={cx('chip border', statusStyle(status), className)}>{status}</span>;
}

export function EligibilityBadge({ status, label, className }: { status: string; label?: string; className?: string }) {
  const style =
    status === 'Eligible'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
      : status === 'Conditional'
        ? 'border-violet-200 bg-violet-50 text-violet-700'
        : 'border-red-200 bg-red-50 text-red-700';
  const text = label ?? (status === 'Eligible' ? 'Eligible for donation' : status === 'Conditional' ? 'Conditional – review needed' : 'Donation blocked');
  return <span className={cx('chip border', style, className)}>{text}</span>;
}

export function Pill({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx('chip border border-line bg-white text-forest-800', className)}>{children}</span>;
}
