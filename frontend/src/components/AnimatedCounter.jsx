import React, { useEffect, useRef, useState } from 'react';
import { useVisibilityPause } from '../hooks/useVisibilityPause';

export default function AnimatedCounter({
  value = 0,
  decimals = 0,
  duration = 550,
  prefix = '',
  suffix = '',
  className = 'tabular-nums',
  style = undefined,
}) {
  const numericTarget = Number(value);
  const isValid = Number.isFinite(numericTarget);
  const { shouldAnimate } = useVisibilityPause();
  const [displayVal, setDisplayVal] = useState(() => (isValid ? numericTarget : 0));
  const currentRef = useRef(isValid ? numericTarget : 0);

  useEffect(() => {
    if (!isValid) return undefined;
    if (!shouldAnimate) {
      currentRef.current = numericTarget;
      setDisplayVal(numericTarget);
      return undefined;
    }

    const startVal = currentRef.current;
    const diff = numericTarget - startVal;
    if (Math.abs(diff) < 0.001) {
      currentRef.current = numericTarget;
      setDisplayVal(numericTarget);
      return undefined;
    }

    let rafId = null;
    const startTime = performance.now();

    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = startVal + diff * eased;
      currentRef.current = next;
      setDisplayVal(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        currentRef.current = numericTarget;
        setDisplayVal(numericTarget);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [numericTarget, isValid, duration, shouldAnimate]);

  if (!isValid) {
    return (
      <span className={className} style={style}>
        {String(value)}
      </span>
    );
  }

  const formatted = decimals > 0 ? displayVal.toFixed(decimals) : Math.round(displayVal).toLocaleString();

  return (
    <span className={className} style={style}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
