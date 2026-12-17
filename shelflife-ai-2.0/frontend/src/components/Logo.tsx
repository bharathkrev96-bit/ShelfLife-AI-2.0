import { Link } from 'react-router-dom';
import { cx } from '../lib/format';

export function LogoMark({ size = 38 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id="sl-logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1B5C46" />
          <stop offset="1" stopColor="#051913" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="url(#sl-logo-bg)" />
      <path d="M18 33a15 15 0 0 1 25.5-10.7" fill="none" stroke="#B7E36B" strokeWidth="4" strokeLinecap="round" />
      <path d="M44 21v9h-9" fill="none" stroke="#B7E36B" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M46 32a15 15 0 0 1-26.5 9.5" fill="none" stroke="#7CC7A1" strokeWidth="4" strokeLinecap="round" />
      <path d="M19 44v-9h9" fill="none" stroke="#7CC7A1" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M32 39c-1-7 3-12 10-13 0 8-3 12-10 13Z" fill="#B7E36B" />
    </svg>
  );
}

interface LogoProps {
  theme?: 'light' | 'dark';
  to?: string;
  compact?: boolean;
  className?: string;
}

export function Logo({ theme = 'dark', to = '/', compact = false, className }: LogoProps) {
  return (
    <Link to={to} className={cx('inline-flex items-center gap-2.5', className)} aria-label="ShelfLife AI 2.0 home">
      <LogoMark size={compact ? 32 : 38} />
      <span className="flex items-baseline gap-1.5">
        <span className={cx('font-display text-[1.22rem] font-extrabold leading-none tracking-[-0.035em]', theme === 'light' ? 'text-white' : 'text-forest-950')}>
          ShelfLife
        </span>
        <span className="rounded-md bg-lime-400 px-1.5 py-0.5 font-display text-[10px] font-extrabold leading-none tracking-wide text-forest-950">
          AI 2.0
        </span>
      </span>
    </Link>
  );
}
