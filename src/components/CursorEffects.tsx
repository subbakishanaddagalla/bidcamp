import React, { useEffect, useRef } from 'react';

export const CursorEffects: React.FC<{ enabled: boolean }> = ({ enabled }) => {
  const spotRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    const prefersReduced = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    const isCoarsePointer = window.matchMedia?.(
      '(hover: none) and (pointer: coarse)'
    ).matches;
    if (prefersReduced || isCoarsePointer) return;

    const spot = spotRef.current;
    if (!spot) return;

    let raf = 0;
    let targetX = window.innerWidth * 0.5;
    let targetY = window.innerHeight * 0.28;
    let currentX = targetX;
    let currentY = targetY;

    let hoveredGlow: HTMLElement | null = null;
    let hoveredTilt: HTMLElement | null = null;

    const resetGlow = (el: HTMLElement | null) => {
      if (el) el.style.setProperty('--bc-glow-o', '0');
    };

    const resetTilt = (el: HTMLElement | null) => {
      if (!el) return;
      el.style.removeProperty('--tilt-rx');
      el.style.removeProperty('--tilt-ry');
    };

    const tick = () => {
      raf = 0;
      const dx = targetX - currentX;
      const dy = targetY - currentY;
      currentX += dx * 0.09;
      currentY += dy * 0.09;

      spot.style.transform = `translate3d(${currentX.toFixed(1)}px, ${currentY.toFixed(1)}px, 0) translate(-50%, -50%)`;

      if (Math.hypot(dx, dy) > 0.6) {
        raf = window.requestAnimationFrame(tick);
      }
    };

    const startLoop = () => {
      if (!raf) raf = window.requestAnimationFrame(tick);
    };

    const handleMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      targetX = e.clientX;
      targetY = e.clientY;
      startLoop();

      const node = e.target instanceof Element ? e.target : null;

      // Subtle card surface light sheen
      const nextGlow = node?.closest<HTMLElement>('[data-cursor-glow]') ?? null;
      if (hoveredGlow && hoveredGlow !== nextGlow) resetGlow(hoveredGlow);
      hoveredGlow = nextGlow;
      if (hoveredGlow) {
        const rect = hoveredGlow.getBoundingClientRect();
        hoveredGlow.style.setProperty('--bc-cx', `${(e.clientX - rect.left).toFixed(1)}px`);
        hoveredGlow.style.setProperty('--bc-cy', `${(e.clientY - rect.top).toFixed(1)}px`);
        hoveredGlow.style.setProperty('--bc-glow-o', '1');
      }

      // Subtle 3D tilt on featured cards
      const nextTilt = node?.closest<HTMLElement>('[data-cursor-tilt]') ?? null;
      if (hoveredTilt && hoveredTilt !== nextTilt) resetTilt(hoveredTilt);
      hoveredTilt = nextTilt;
      if (hoveredTilt) {
        const rect = hoveredTilt.getBoundingClientRect();
        const nx = (e.clientX - (rect.left + rect.width / 2)) / Math.max(rect.width / 2, 1);
        const ny = (e.clientY - (rect.top + rect.height / 2)) / Math.max(rect.height / 2, 1);
        const maxDeg = Number(hoveredTilt.dataset.tiltMax || 2.5);
        hoveredTilt.style.setProperty('--tilt-rx', `${(-ny * maxDeg).toFixed(2)}deg`);
        hoveredTilt.style.setProperty('--tilt-ry', `${(nx * maxDeg).toFixed(2)}deg`);
      }
    };

    const clearHover = () => {
      resetGlow(hoveredGlow);
      resetTilt(hoveredTilt);
      hoveredGlow = null;
      hoveredTilt = null;
    };

    spot.style.transform = `translate3d(${currentX}px, ${currentY}px, 0) translate(-50%, -50%)`;

    window.addEventListener('pointermove', handleMove, { passive: true });
    window.addEventListener('scroll', clearHover, { passive: true });
    window.addEventListener('blur', clearHover);
    document.documentElement.addEventListener('pointerleave', clearHover);

    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('scroll', clearHover);
      window.removeEventListener('blur', clearHover);
      document.documentElement.removeEventListener('pointerleave', clearHover);
      if (raf) window.cancelAnimationFrame(raf);
      clearHover();
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <div
        ref={spotRef}
        className="bc-cursor-spotlight absolute left-0 top-0 h-[580px] w-[580px] rounded-full will-change-transform"
      />
    </div>
  );
};
