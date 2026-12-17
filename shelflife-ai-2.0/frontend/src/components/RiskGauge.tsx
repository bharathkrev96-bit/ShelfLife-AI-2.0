import { motion } from 'framer-motion';
import { AnimatedNumber } from './AnimatedNumber';
import { cx, RISK_STYLES } from '../lib/format';
import type { RiskLevel } from '../lib/types';

interface RiskGaugeProps {
  score: number;
  level: RiskLevel;
  size?: number;
  label?: string;
  caption?: string;
  className?: string;
}

export function RiskGauge({ score, level, size = 176, label = 'Risk score', caption, className }: RiskGaugeProps) {
  const style = RISK_STYLES[level] ?? RISK_STYLES.Medium;
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));

  return (
    <div className={cx('flex flex-col items-center', className)}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="70" cy="70" r={radius} fill="none" stroke="#E9EDE6" strokeWidth="10" />
          <motion.circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke={style.hex}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: circumference * (1 - clamped / 100) }}
            transition={{ duration: 1.15, ease: [0.16, 1, 0.3, 1] }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="eyebrow !tracking-[0.16em] text-muted">{label}</span>
          <span className="mt-0.5 font-display text-[2rem] font-extrabold leading-none tracking-tight text-forest-950" style={{ fontSize: size * 0.2 }}>
            <AnimatedNumber value={score} format={(value) => String(Math.round(value))} />
          </span>
          <span className="text-[11px] font-medium text-muted">out of 100</span>
        </div>
      </div>
      <div className="mt-2 flex flex-col items-center gap-1">
        <span className={cx('chip border', style.bg, style.text, style.border)}>
          <span className={cx('h-1.5 w-1.5 rounded-full', style.dot)} />
          {level} risk
        </span>
        {caption && <span className="text-xs font-medium text-muted">{caption}</span>}
      </div>
    </div>
  );
}
