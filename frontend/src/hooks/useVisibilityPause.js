import { useState, useEffect } from 'react';

export function useVisibilityPause() {
  const [isVisible, setIsVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible'
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    const onVisChange = () => {
      setIsVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', onVisChange);

    let mql = null;
    const onMotionChange = (e) => setPrefersReducedMotion(Boolean(e.matches));
    if (typeof window !== 'undefined' && window.matchMedia) {
      mql = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (mql.addEventListener) {
        mql.addEventListener('change', onMotionChange);
      }
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      if (mql && mql.removeEventListener) {
        mql.removeEventListener('change', onMotionChange);
      }
    };
  }, []);

  return {
    isVisible,
    prefersReducedMotion,
    shouldAnimate: isVisible && !prefersReducedMotion,
  };
}

export default useVisibilityPause;
