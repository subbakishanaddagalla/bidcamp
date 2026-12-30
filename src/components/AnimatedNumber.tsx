import React, { useEffect, useRef, useState } from 'react';

interface AnimatedNumberProps {
  value: number;
  durationMs?: number;
  className?: string;
}

export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  durationMs = 420,
  className = '',
}) => {
  const [display, setDisplay] = useState(value);
  const currentRef = useRef(value);

  useEffect(() => {
    const startVal = currentRef.current;
    if (startVal === value) return;

    if (
      typeof window === 'undefined' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      currentRef.current = value;
      setDisplay(value);
      return;
    }

    let raf = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min((now - startTime) / durationMs, 1);
      // Smooth easeOutQuart curve
      const eased = 1 - Math.pow(1 - t, 4);
      const next = Math.round(startVal + (value - startVal) * eased);
      currentRef.current = next;
      setDisplay(next);
      if (t < 1) {
        raf = window.requestAnimationFrame(step);
      } else {
        currentRef.current = value;
        setDisplay(value);
      }
    };

    raf = window.requestAnimationFrame(step);
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [value, durationMs]);

  return <span className={className}>{display}</span>;
};
