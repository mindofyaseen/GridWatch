import React, { useEffect, useRef } from "react";

export const CursorSpotlight: React.FC = () => {
  const glowRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isCoarse = window.matchMedia("(pointer: coarse)").matches;
    if (prefersReduced || isCoarse) return;

    let targetX = window.innerWidth / 2;
    let targetY = window.innerHeight / 2;
    let currentX = targetX;
    let currentY = targetY;
    let ringX = targetX;
    let ringY = targetY;
    let isInteractive = false;
    let rafId = 0;

    const handleMove = (e: MouseEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;

      const target = e.target as HTMLElement | null;
      isInteractive = Boolean(
        target?.closest("button, a, select, input, [role='button'], canvas")
      );

      const card = target?.closest(".solar-card") as HTMLElement | null;
      if (card) {
        const rect = card.getBoundingClientRect();
        card.style.setProperty("--card-mx", `${e.clientX - rect.left}px`);
        card.style.setProperty("--card-my", `${e.clientY - rect.top}px`);
      }
    };

    const tick = () => {
      currentX += (targetX - currentX) * 0.14;
      currentY += (targetY - currentY) * 0.14;
      ringX += (targetX - ringX) * 0.24;
      ringY += (targetY - ringY) * 0.24;

      if (glowRef.current) {
        glowRef.current.style.transform = `translate3d(${currentX - 180}px, ${currentY - 180}px, 0)`;
      }
      if (ringRef.current) {
        const scale = isInteractive ? 1.55 : 1;
        ringRef.current.style.transform = `translate3d(${ringX - 14}px, ${ringY - 14}px, 0) scale(${scale})`;
        ringRef.current.style.borderColor = isInteractive
          ? "rgba(5, 150, 105, 0.55)"
          : "rgba(245, 158, 11, 0.35)";
      }
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener("mousemove", handleMove, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("mousemove", handleMove);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <>
      <div
        ref={glowRef}
        aria-hidden="true"
        className="no-print pointer-events-none fixed left-0 top-0 z-0 hidden h-[360px] w-[360px] rounded-full opacity-70 blur-3xl md:block"
        style={{
          background:
            "radial-gradient(circle, rgba(245,158,11,0.11) 0%, rgba(16,185,129,0.06) 45%, transparent 72%)",
        }}
      />
      <div
        ref={ringRef}
        aria-hidden="true"
        className="no-print pointer-events-none fixed left-0 top-0 z-50 hidden h-7 w-7 rounded-full border transition-[border-color] duration-150 md:block"
        style={{
          borderColor: "rgba(245, 158, 11, 0.35)",
          backgroundColor: "rgba(255, 255, 255, 0.04)",
        }}
      />
    </>
  );
};
