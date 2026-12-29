"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import styles from "./Snowfall.module.scss";

interface Flake {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  driftX: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  opacity: number;
  spriteIndex: 0 | 1 | 2;
}

interface SnowfallProps {
  /** Multiplier for particle density (1 = matches reference recording). */
  density?: number;
  /** Optional accessible pause/play control (WCAG 2.2.2). */
  showToggle?: boolean;
}

interface ContentVisibilityEvent extends Event {
  skipped?: boolean;
}

/**
 * Pre-renders three soft circular snow sprites onto tiny offscreen canvases
 * so each frame uses fast drawImage() calls instead of per-flake radial gradients.
 */
function createSnowSprites(dpr: number): HTMLCanvasElement[] {
  const specs: Array<{ size: number; coreStop: number; midAlpha: number }> = [
    // 0: Far layer — crisp tiny speck with subtle anti-aliased edge
    { size: 8, coreStop: 0.45, midAlpha: 0.7 },
    // 1: Mid layer — delicate glowing snowflake dot
    { size: 14, coreStop: 0.32, midAlpha: 0.55 },
    // 2: Near layer — soft bokeh-style foreground flake
    { size: 22, coreStop: 0.22, midAlpha: 0.4 },
  ];

  return specs.map(({ size, coreStop, midAlpha }) => {
    const px = Math.ceil(size * dpr);
    const offscreen = document.createElement("canvas");
    offscreen.width = px;
    offscreen.height = px;
    const ctx = offscreen.getContext("2d");
    if (ctx) {
      const half = px / 2;
      const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0, "rgba(255, 255, 255, 1)");
      grad.addColorStop(coreStop, `rgba(255, 255, 255, ${midAlpha})`);
      grad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, px, px);
    }
    return offscreen;
  });
}

function createFlake(width: number, height: number, scatterY: boolean): Flake {
  const layerRoll = Math.random();
  let spriteIndex: 0 | 1 | 2;
  let radius: number;
  let speedY: number;
  let opacity: number;
  let swayAmp: number;
  let swayFreq: number;

  if (layerRoll < 0.46) {
    // Far depth layer: tiny, subtle, slow
    spriteIndex = 0;
    radius = 0.9 + Math.random() * 0.7;
    speedY = 16 + Math.random() * 14;
    opacity = 0.18 + Math.random() * 0.18;
    swayAmp = 6 + Math.random() * 10;
    swayFreq = 0.35 + Math.random() * 0.35;
  } else if (layerRoll < 0.84) {
    // Mid depth layer: delicate visible snow dots
    spriteIndex = 1;
    radius = 1.6 + Math.random() * 1.1;
    speedY = 30 + Math.random() * 20;
    opacity = 0.34 + Math.random() * 0.24;
    swayAmp = 12 + Math.random() * 14;
    swayFreq = 0.45 + Math.random() * 0.45;
  } else {
    // Near depth layer: occasional soft foreground flakes
    spriteIndex = 2;
    radius = 2.7 + Math.random() * 1.6;
    speedY = 48 + Math.random() * 24;
    opacity = 0.48 + Math.random() * 0.24;
    swayAmp = 16 + Math.random() * 16;
    swayFreq = 0.5 + Math.random() * 0.45;
  }

  return {
    x: Math.random() * width,
    y: scatterY ? Math.random() * height : -radius * 3 - Math.random() * 30,
    radius,
    speedY,
    // Gentle ambient horizontal drift matching the calm recording
    driftX: (Math.random() - 0.42) * 10,
    swayAmp,
    swayFreq,
    phase: Math.random() * Math.PI * 2,
    opacity,
    spriteIndex,
  };
}

export const Snowfall: React.FC<SnowfallProps> = ({ density = 1, showToggle = true }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [userPaused, setUserPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  // Sync reduced-motion media query
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mq.matches);

    const onChange = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const isRunning = !userPaused && !prefersReducedMotion;

  const toggleSnowfall = useCallback(() => {
    setUserPaused((prev) => !prev);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    // Clear canvas cleanly when paused or reduced motion is active
    if (!isRunning) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let sprites = createSnowSprites(dpr);
    let flakes: Flake[] = [];
    let rafId: number | null = null;
    let lastTime = 0;
    let elapsed = 0;
    let isSkipped = false;

    const targetCount = (w: number, h: number) => {
      const base = Math.round(((w * h) / 26000) * density);
      return Math.max(32, Math.min(96, base));
    };

    const resize = () => {
      const prevW = width || window.innerWidth;
      const prevH = height || window.innerHeight;
      width = window.innerWidth;
      height = window.innerHeight;
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);

      if (nextDpr !== dpr) {
        dpr = nextDpr;
        sprites = createSnowSprites(dpr);
      }

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const desired = targetCount(width, height);
      if (flakes.length === 0) {
        flakes = Array.from({ length: desired }, () => createFlake(width, height, true));
      } else {
        // Proportionally remap existing flakes on resize
        const sx = width / prevW;
        const sy = height / prevH;
        for (const f of flakes) {
          f.x *= sx;
          f.y *= sy;
        }
        while (flakes.length < desired) {
          flakes.push(createFlake(width, height, true));
        }
        if (flakes.length > desired) {
          flakes.length = desired;
        }
      }
    };

    const renderFrame = (now: number) => {
      if (isSkipped || document.visibilityState === "hidden") {
        rafId = null;
        return;
      }

      if (lastTime === 0) lastTime = now;
      // Clamp dt to avoid jumps after tab switch or frame hiccup
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.speedY * dt;
        f.x += f.driftX * dt;

        const swayOffset = Math.sin(elapsed * f.swayFreq + f.phase) * f.swayAmp;
        const drawX = f.x + swayOffset;
        const drawSize = f.radius * 2.8;

        // Recycle seamlessly once past bottom or sides
        if (f.y - drawSize > height) {
          flakes[i] = createFlake(width, height, false);
          continue;
        }
        if (f.x < -f.swayAmp - 20) {
          f.x = width + f.swayAmp + 10;
        } else if (f.x > width + f.swayAmp + 20) {
          f.x = -f.swayAmp - 10;
        }

        ctx.globalAlpha = f.opacity;
        ctx.drawImage(
          sprites[f.spriteIndex],
          drawX - drawSize / 2,
          f.y - drawSize / 2,
          drawSize,
          drawSize,
        );
      }

      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(renderFrame);
    };

    const startLoop = () => {
      if (rafId !== null || isSkipped || document.visibilityState === "hidden") return;
      lastTime = 0;
      rafId = requestAnimationFrame(renderFrame);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const handleContentVisibility = (event: Event) => {
      const cvEvent = event as ContentVisibilityEvent;
      isSkipped = Boolean(cvEvent.skipped);
      if (isSkipped) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    resize();
    startLoop();

    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", handleVisibilityChange);

    const supportsContentVisibility = "contentVisibility" in document.documentElement.style;
    let observer: IntersectionObserver | null = null;

    if (supportsContentVisibility) {
      container.addEventListener("contentvisibilityautostatechange", handleContentVisibility);
    } else if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver((entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        isSkipped = !visible;
        if (isSkipped) {
          stopLoop();
        } else {
          startLoop();
        }
      });
      observer.observe(container);
    }

    return () => {
      stopLoop();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (supportsContentVisibility) {
        container.removeEventListener("contentvisibilityautostatechange", handleContentVisibility);
      }
      if (observer) {
        observer.disconnect();
      }
    };
  }, [density, isRunning]);

  const buttonLabel = isRunning ? "Pause snowfall" : "Play snowfall";

  return (
    <>
      <div ref={containerRef} className={styles.snowfallLayer} aria-hidden="true">
        <canvas ref={canvasRef} className={styles.canvas} />
      </div>
      {showToggle && !prefersReducedMotion && (
        <button
          type="button"
          className={`${styles.toggleButton} ${!isRunning ? styles.paused : ""}`}
          onClick={toggleSnowfall}
          aria-label={buttonLabel}
          title={buttonLabel}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {isRunning ? (
              <>
                <line x1="12" y1="2" x2="12" y2="22" />
                <line x1="2" y1="12" x2="22" y2="12" />
                <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
                <line x1="19.07" y1="4.93" x2="4.93" y2="19.07" />
              </>
            ) : (
              <>
                <line x1="12" y1="2" x2="12" y2="22" opacity="0.45" />
                <line x1="2" y1="12" x2="22" y2="12" opacity="0.45" />
                <line x1="4" y1="4" x2="20" y2="20" />
              </>
            )}
          </svg>
        </button>
      )}
    </>
  );
};
