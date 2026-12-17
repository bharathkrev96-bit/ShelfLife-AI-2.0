import { animate } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { formatNumber } from '../lib/format';

interface AnimatedNumberProps {
  value: number;
  format?: (value: number) => string;
  duration?: number;
  className?: string;
}

/** Animated KPI counter driven by Framer Motion. */
export function AnimatedNumber({ value, format, duration = 1.15, className }: AnimatedNumberProps) {
  const formatRef = useRef(format ?? ((latest: number) => formatNumber(latest, 0)));
  formatRef.current = format ?? ((latest: number) => formatNumber(latest, 0));
  const [display, setDisplay] = useState(() => formatRef.current(0));

  useEffect(() => {
    const controls = animate(0, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => setDisplay(formatRef.current(latest)),
    });
    return () => controls.stop();
  }, [value, duration]);

  return (
    <span className={className} aria-label={formatRef.current(value)}>
      {display}
    </span>
  );
}
