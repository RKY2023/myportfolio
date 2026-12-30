"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ALL_SEASONAL_EFFECTS,
  getActiveFestival,
  getMsUntilNextDay,
  isValidSeasonalEffectId,
  type SeasonalEffectId,
} from "@/lib/seasonalSchedule";
import styles from "./SeasonalEffects.module.scss";

interface SeasonalEffectsProps {
  /** IANA time zone for scheduling festival dates (default: Asia/Kolkata / IST). */
  timeZone?: string;
  /** Multiplier for particle density (1 = refined LeetCode-style density). */
  density?: number;
  /** Optional override to force a specific effect (e.g. "diwali") for testing. */
  forceEffect?: SeasonalEffectId | null;
  /** Show accessible Pause/Play toggle button (WCAG 2.2.2). */
  showToggle?: boolean;
}

interface ContentVisibilityEvent extends Event {
  skipped?: boolean;
}

type SpriteShape = "bokeh" | "heart" | "petal" | "ribbon" | "rain" | "sparkle";
type MotionMode = "fall" | "rise" | "rain" | "swirl" | "float";

interface EffectPreset {
  shape: SpriteShape;
  motion: MotionMode;
  colors: string[];
  /** Base area divisor (smaller = denser; 26000 ≈ 75 particles on 1080p) */
  areaDivisor: number;
  minCount: number;
  maxCount: number;
  minRadius: number;
  maxRadius: number;
  minSpeed: number;
  maxSpeed: number;
  minOpacity: number;
  maxOpacity: number;
  swayAmp: [number, number];
  driftX: [number, number];
  rotate?: boolean;
  pulse?: boolean;
  /** Subtle slow starburst accents (New Year / Diwali — strictly non-flashing) */
  softBursts?: boolean;
}

const EFFECT_PRESETS: Record<SeasonalEffectId, EffectPreset> = {
  "new-year": {
    shape: "sparkle",
    motion: "rise",
    colors: ["#FDE68A", "#F59E0B", "#E2E8F0", "#FEF3C7"],
    areaDivisor: 28000,
    minCount: 28,
    maxCount: 78,
    minRadius: 1.4,
    maxRadius: 3.6,
    minSpeed: 18,
    maxSpeed: 46,
    minOpacity: 0.22,
    maxOpacity: 0.68,
    swayAmp: [10, 24],
    driftX: [-5, 5],
    pulse: true,
    softBursts: true,
  },
  valentine: {
    shape: "heart",
    motion: "rise",
    colors: ["#FB7185", "#F43F5E", "#FDA4AF", "#FFE4E6"],
    areaDivisor: 34000,
    minCount: 22,
    maxCount: 58,
    minRadius: 2.8,
    maxRadius: 6.2,
    minSpeed: 16,
    maxSpeed: 38,
    minOpacity: 0.16,
    maxOpacity: 0.48,
    swayAmp: [14, 30],
    driftX: [-4, 6],
    rotate: true,
  },
  holi: {
    shape: "bokeh",
    motion: "float",
    colors: ["#EC4899", "#F59E0B", "#06B6D4", "#A855F7", "#10B981", "#FB7185"],
    areaDivisor: 27000,
    minCount: 30,
    maxCount: 80,
    minRadius: 2.0,
    maxRadius: 5.4,
    minSpeed: 14,
    maxSpeed: 34,
    minOpacity: 0.16,
    maxOpacity: 0.44,
    swayAmp: [18, 36],
    driftX: [-8, 12],
  },
  "april-fools": {
    shape: "ribbon",
    motion: "fall",
    colors: ["#38BDF8", "#F472B6", "#FACC15", "#4ADE80", "#C084FC"],
    areaDivisor: 32000,
    minCount: 24,
    maxCount: 64,
    minRadius: 2.6,
    maxRadius: 5.2,
    minSpeed: 24,
    maxSpeed: 54,
    minOpacity: 0.22,
    maxOpacity: 0.56,
    swayAmp: [16, 32],
    driftX: [-6, 8],
    rotate: true,
  },
  "workers-day": {
    shape: "bokeh",
    motion: "rise",
    colors: ["#F59E0B", "#EA580C", "#FBBF24", "#FED7AA"],
    areaDivisor: 30000,
    minCount: 26,
    maxCount: 70,
    minRadius: 1.2,
    maxRadius: 3.4,
    minSpeed: 20,
    maxSpeed: 52,
    minOpacity: 0.18,
    maxOpacity: 0.58,
    swayAmp: [10, 22],
    driftX: [-4, 10],
    pulse: true,
  },
  "june-summer": {
    shape: "bokeh",
    motion: "float",
    colors: ["#34D399", "#A7F3D0", "#FDE047", "#6EE7B7"],
    areaDivisor: 32000,
    minCount: 24,
    maxCount: 62,
    minRadius: 1.5,
    maxRadius: 3.8,
    minSpeed: 10,
    maxSpeed: 24,
    minOpacity: 0.16,
    maxOpacity: 0.54,
    swayAmp: [18, 36],
    driftX: [-6, 6],
    pulse: true,
  },
  "july-monsoon": {
    shape: "rain",
    motion: "rain",
    colors: ["#CBD5E1", "#93C5FD", "#E2E8F0"],
    areaDivisor: 22000,
    minCount: 40,
    maxCount: 95,
    minRadius: 0.9,
    maxRadius: 1.7,
    minSpeed: 260,
    maxSpeed: 460,
    minOpacity: 0.12,
    maxOpacity: 0.34,
    swayAmp: [0, 0],
    driftX: [-48, -30],
  },
  "independence-day": {
    shape: "petal",
    motion: "fall",
    colors: ["#FF9933", "#FFFFFF", "#138808", "#FF9933", "#FFFFFF", "#138808", "#60A5FA"],
    areaDivisor: 29000,
    minCount: 28,
    maxCount: 72,
    minRadius: 2.6,
    maxRadius: 5.4,
    minSpeed: 20,
    maxSpeed: 46,
    minOpacity: 0.22,
    maxOpacity: 0.58,
    swayAmp: [14, 28],
    driftX: [-4, 10],
    rotate: true,
  },
  "ganesh-chaturthi": {
    shape: "petal",
    motion: "fall",
    colors: ["#F97316", "#FB923C", "#FACC15", "#FDE047", "#FDBA74"],
    areaDivisor: 29000,
    minCount: 28,
    maxCount: 72,
    minRadius: 2.4,
    maxRadius: 5.2,
    minSpeed: 18,
    maxSpeed: 42,
    minOpacity: 0.2,
    maxOpacity: 0.56,
    swayAmp: [14, 30],
    driftX: [-5, 8],
    rotate: true,
  },
  navratri: {
    shape: "sparkle",
    motion: "swirl",
    colors: ["#F43F5E", "#A855F7", "#F59E0B", "#EC4899", "#FDE047"],
    areaDivisor: 28000,
    minCount: 30,
    maxCount: 76,
    minRadius: 1.5,
    maxRadius: 3.8,
    minSpeed: 16,
    maxSpeed: 38,
    minOpacity: 0.2,
    maxOpacity: 0.62,
    swayAmp: [24, 48],
    driftX: [-6, 6],
    pulse: true,
  },
  diwali: {
    shape: "sparkle",
    motion: "rise",
    colors: ["#FBBF24", "#F59E0B", "#FDE68A", "#FB923C", "#FFFBEB"],
    areaDivisor: 26000,
    minCount: 32,
    maxCount: 84,
    minRadius: 1.4,
    maxRadius: 3.8,
    minSpeed: 18,
    maxSpeed: 48,
    minOpacity: 0.24,
    maxOpacity: 0.72,
    swayAmp: [10, 24],
    driftX: [-4, 6],
    pulse: true,
    softBursts: true,
  },
  "christmas-snowfall": {
    shape: "bokeh",
    motion: "fall",
    colors: ["#FFFFFF"],
    areaDivisor: 26000,
    minCount: 32,
    maxCount: 96,
    minRadius: 0.9,
    maxRadius: 4.3,
    minSpeed: 16,
    maxSpeed: 72,
    minOpacity: 0.18,
    maxOpacity: 0.72,
    swayAmp: [6, 32],
    driftX: [-4.2, 5.8],
  },
};

interface Particle {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  driftX: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  opacity: number;
  angle: number;
  spin: number;
  spriteIndex: number;
}

interface SoftBurst {
  x: number;
  y: number;
  age: number;
  duration: number;
  maxRadius: number;
  color: string;
  sparks: Array<{ angle: number; speed: number; size: number }>;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const num = Number.parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * Pre-renders crisp offscreen sprites per palette color for fast drawImage() blitting.
 */
function buildSprites(preset: EffectPreset, dpr: number): HTMLCanvasElement[] {
  // Special 3-layer bokeh sprites for Christmas snowfall (exact match to reference recording)
  if (preset.shape === "bokeh" && preset.colors.length === 1 && preset.colors[0] === "#FFFFFF") {
    const specs = [
      { size: 8, coreStop: 0.45, midAlpha: 0.7 },
      { size: 14, coreStop: 0.32, midAlpha: 0.55 },
      { size: 22, coreStop: 0.22, midAlpha: 0.4 },
    ];
    return specs.map(({ size, coreStop, midAlpha }) => {
      const px = Math.ceil(size * dpr);
      const c = document.createElement("canvas");
      c.width = px;
      c.height = px;
      const ctx = c.getContext("2d");
      if (ctx) {
        const half = px / 2;
        const g = ctx.createRadialGradient(half, half, 0, half, half, half);
        g.addColorStop(0, "rgba(255, 255, 255, 1)");
        g.addColorStop(coreStop, `rgba(255, 255, 255, ${midAlpha})`);
        g.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, px, px);
      }
      return c;
    });
  }

  return preset.colors.map((hex) => {
    const [r, g, b] = hexToRgb(hex);
    const baseSize = preset.shape === "rain" ? 28 : 24;
    const px = Math.ceil(baseSize * dpr);
    const c = document.createElement("canvas");
    c.width = px;
    c.height = px;
    const ctx = c.getContext("2d");
    if (!ctx) return c;

    ctx.scale(dpr, dpr);
    const half = baseSize / 2;

    if (preset.shape === "bokeh") {
      const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
      grad.addColorStop(0.35, `rgba(${r},${g},${b},0.55)`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, baseSize, baseSize);
    } else if (preset.shape === "sparkle") {
      // Soft glowing core + subtle 4-point star glint
      const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0, `rgba(255,255,255,0.95)`);
      grad.addColorStop(0.28, `rgba(${r},${g},${b},0.75)`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, baseSize, baseSize);

      ctx.strokeStyle = `rgba(${r},${g},${b},0.7)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(half, 3);
      ctx.lineTo(half, baseSize - 3);
      ctx.moveTo(3, half);
      ctx.lineTo(baseSize - 3, half);
      ctx.stroke();
    } else if (preset.shape === "heart") {
      ctx.fillStyle = `rgba(${r},${g},${b},0.92)`;
      ctx.beginPath();
      const s = 6.5;
      ctx.moveTo(half, half + s * 0.65);
      ctx.bezierCurveTo(half - s * 1.2, half - s * 0.1, half - s * 0.85, half - s * 1.05, half, half - s * 0.35);
      ctx.bezierCurveTo(half + s * 0.85, half - s * 1.05, half + s * 1.2, half - s * 0.1, half, half + s * 0.65);
      ctx.fill();
    } else if (preset.shape === "petal") {
      ctx.fillStyle = `rgba(${r},${g},${b},0.9)`;
      ctx.beginPath();
      ctx.ellipse(half, half, 7, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (preset.shape === "ribbon") {
      ctx.fillStyle = `rgba(${r},${g},${b},0.92)`;
      ctx.beginPath();
      ctx.roundRect(half - 6, half - 2.4, 12, 4.8, 2);
      ctx.fill();
    } else if (preset.shape === "rain") {
      const grad = ctx.createLinearGradient(half + 2, 2, half - 2, baseSize - 2);
      grad.addColorStop(0, `rgba(${r},${g},${b},0)`);
      grad.addColorStop(0.5, `rgba(${r},${g},${b},0.75)`);
      grad.addColorStop(1, `rgba(${r},${g},${b},1)`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(half + 2.2, 2);
      ctx.lineTo(half - 2.2, baseSize - 2);
      ctx.stroke();
    }

    return c;
  });
}

function spawnParticle(
  effectId: SeasonalEffectId,
  preset: EffectPreset,
  spriteCount: number,
  width: number,
  height: number,
  scatterY: boolean,
): Particle {
  // Exact 3-layer distribution for Christmas snowfall
  if (effectId === "christmas-snowfall") {
    const roll = Math.random();
    if (roll < 0.46) {
      return {
        x: Math.random() * width,
        y: scatterY ? Math.random() * height : -18 - Math.random() * 24,
        radius: 0.9 + Math.random() * 0.7,
        speedY: 16 + Math.random() * 14,
        driftX: (Math.random() - 0.42) * 10,
        swayAmp: 6 + Math.random() * 10,
        swayFreq: 0.35 + Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
        opacity: 0.18 + Math.random() * 0.18,
        angle: 0,
        spin: 0,
        spriteIndex: 0,
      };
    }
    if (roll < 0.84) {
      return {
        x: Math.random() * width,
        y: scatterY ? Math.random() * height : -20 - Math.random() * 24,
        radius: 1.6 + Math.random() * 1.1,
        speedY: 30 + Math.random() * 20,
        driftX: (Math.random() - 0.42) * 10,
        swayAmp: 12 + Math.random() * 14,
        swayFreq: 0.45 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
        opacity: 0.34 + Math.random() * 0.24,
        angle: 0,
        spin: 0,
        spriteIndex: 1,
      };
    }
    return {
      x: Math.random() * width,
      y: scatterY ? Math.random() * height : -24 - Math.random() * 30,
      radius: 2.7 + Math.random() * 1.6,
      speedY: 48 + Math.random() * 24,
      driftX: (Math.random() - 0.42) * 10,
      swayAmp: 16 + Math.random() * 16,
      swayFreq: 0.5 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
      opacity: 0.48 + Math.random() * 0.24,
      angle: 0,
      spin: 0,
      spriteIndex: 2,
    };
  }

  const radius = rand(preset.minRadius, preset.maxRadius);
  const speedMag = rand(preset.minSpeed, preset.maxSpeed);
  const isRising = preset.motion === "rise";
  const speedY = isRising ? -speedMag : speedMag;

  let y: number;
  if (scatterY) {
    y = Math.random() * height;
  } else if (isRising) {
    y = height + radius * 4 + Math.random() * 30;
  } else {
    y = -radius * 4 - Math.random() * 35;
  }

  return {
    x: Math.random() * width,
    y,
    radius,
    speedY,
    driftX: rand(preset.driftX[0], preset.driftX[1]),
    swayAmp: rand(preset.swayAmp[0], preset.swayAmp[1]),
    swayFreq: rand(0.4, 1.05),
    phase: Math.random() * Math.PI * 2,
    opacity: rand(preset.minOpacity, preset.maxOpacity),
    angle: Math.random() * Math.PI * 2,
    spin: preset.rotate ? rand(-1.4, 1.4) : 0,
    spriteIndex: Math.floor(Math.random() * spriteCount),
  };
}

function createSoftBurst(width: number, height: number, colors: string[]): SoftBurst {
  const sparkCount = 12 + Math.floor(Math.random() * 6);
  const sparks = Array.from({ length: sparkCount }, (_, idx) => {
    const baseAngle = (idx / sparkCount) * Math.PI * 2;
    return {
      angle: baseAngle + rand(-0.14, 0.14),
      speed: rand(0.65, 1.05),
      size: rand(1.4, 2.5),
    };
  });
  return {
    x: width * rand(0.12, 0.88),
    y: height * rand(0.1, 0.48),
    age: 0,
    duration: rand(2.2, 3.2),
    maxRadius: rand(38, 68),
    color: colors[Math.floor(Math.random() * colors.length)],
    sparks,
  };
}

export const SeasonalEffects: React.FC<SeasonalEffectsProps> = ({
  timeZone = "Asia/Kolkata",
  density = 1,
  forceEffect = null,
  showToggle = true,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [activeEffectId, setActiveEffectId] = useState<SeasonalEffectId | null>(null);
  const [userPaused, setUserPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  // Resolve active seasonal effect from URL preview (?effect=...), config forceEffect, or live IST date
  const resolveEffect = useCallback((): SeasonalEffectId | null => {
    if (typeof window !== "undefined") {
      const param = new URLSearchParams(window.location.search).get("effect");
      if (isValidSeasonalEffectId(param)) {
        return param;
      }
      if (param === "none") {
        return null;
      }
    }
    if (forceEffect && isValidSeasonalEffectId(forceEffect)) {
      return forceEffect;
    }
    const festival = getActiveFestival(new Date(), timeZone);
    return festival ? festival.id : null;
  }, [forceEffect, timeZone]);

  // Auto-schedule activation & automatic removal when a festival date window begins or ends
  useEffect(() => {
    let timerId: number | null = null;

    const syncSchedule = () => {
      setActiveEffectId(resolveEffect());
      const delay = getMsUntilNextDay(new Date(), timeZone);
      timerId = window.setTimeout(syncSchedule, delay);
    };

    syncSchedule();

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        if (timerId !== null) window.clearTimeout(timerId);
        syncSchedule();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [resolveEffect, timeZone]);

  // Sync reduced-motion media query
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mq.matches);

    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const isRunning = Boolean(activeEffectId) && !userPaused && !prefersReducedMotion;

  const toggleEffect = useCallback(() => {
    setUserPaused((prev) => !prev);
  }, []);

  // Canvas animation loop
  useEffect(() => {
    if (!activeEffectId) return;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    if (!isRunning) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const preset = EFFECT_PRESETS[activeEffectId];
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let sprites = buildSprites(preset, dpr);
    let particles: Particle[] = [];
    let bursts: SoftBurst[] = [];
    let nextBurstIn = rand(1.8, 3.8);
    let rafId: number | null = null;
    let lastTime = 0;
    let elapsed = 0;
    let isSkipped = false;

    const targetCount = (w: number, h: number) => {
      const base = Math.round(((w * h) / preset.areaDivisor) * density);
      return Math.max(preset.minCount, Math.min(preset.maxCount, base));
    };

    const resize = () => {
      const prevW = width || window.innerWidth;
      const prevH = height || window.innerHeight;
      width = window.innerWidth;
      height = window.innerHeight;
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);

      if (nextDpr !== dpr) {
        dpr = nextDpr;
        sprites = buildSprites(preset, dpr);
      }

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const desired = targetCount(width, height);
      if (particles.length === 0) {
        particles = Array.from({ length: desired }, () =>
          spawnParticle(activeEffectId, preset, sprites.length, width, height, true),
        );
      } else {
        const sx = width / prevW;
        const sy = height / prevH;
        for (const p of particles) {
          p.x *= sx;
          p.y *= sy;
        }
        while (particles.length < desired) {
          particles.push(
            spawnParticle(activeEffectId, preset, sprites.length, width, height, true),
          );
        }
        if (particles.length > desired) {
          particles.length = desired;
        }
      }
    };

    const renderFrame = (now: number) => {
      if (isSkipped || document.visibilityState === "hidden") {
        rafId = null;
        return;
      }

      if (lastTime === 0) lastTime = now;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.y += p.speedY * dt;
        p.x += p.driftX * dt;
        if (p.spin !== 0) {
          p.angle += p.spin * dt;
        }

        const swayOffset =
          p.swayAmp > 0 ? Math.sin(elapsed * p.swayFreq + p.phase) * p.swayAmp : 0;
        const drawX = p.x + swayOffset;
        const drawSize =
          preset.shape === "rain"
            ? p.radius * 18
            : preset.shape === "heart" || preset.shape === "petal" || preset.shape === "ribbon"
              ? p.radius * 3.2
              : p.radius * 2.8;

        // Recycle once off vertical bounds
        const isRising = preset.motion === "rise";
        if (isRising ? p.y + drawSize < 0 : p.y - drawSize > height) {
          particles[i] = spawnParticle(activeEffectId, preset, sprites.length, width, height, false);
          continue;
        }
        if (p.x < -p.swayAmp - 30) {
          p.x = width + p.swayAmp + 20;
        } else if (p.x > width + p.swayAmp + 30) {
          p.x = -p.swayAmp - 20;
        }

        let alpha = p.opacity;
        if (preset.pulse) {
          alpha *= 0.65 + 0.35 * Math.sin(elapsed * 2.1 + p.phase);
        }

        ctx.globalAlpha = alpha;
        const sprite = sprites[p.spriteIndex % sprites.length];

        if (p.spin !== 0) {
          ctx.save();
          ctx.translate(drawX, p.y);
          ctx.rotate(p.angle);
          ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
          ctx.restore();
        } else {
          ctx.drawImage(sprite, drawX - drawSize / 2, p.y - drawSize / 2, drawSize, drawSize);
        }
      }

      // Optional gentle ambient starbursts for New Year & Diwali (smooth slow bloom, low opacity)
      if (preset.softBursts) {
        nextBurstIn -= dt;
        if (nextBurstIn <= 0 && bursts.length < 2) {
          bursts.push(createSoftBurst(width, height, preset.colors));
          nextBurstIn = rand(2.8, 5.4);
        }

        for (let i = bursts.length - 1; i >= 0; i--) {
          const b = bursts[i];
          b.age += dt;
          if (b.age >= b.duration) {
            bursts.splice(i, 1);
            continue;
          }
          const t = b.age / b.duration;
          const easeOut = 1 - Math.pow(1 - t, 3);
          // Smooth bell curve alpha (peaks gently at ~0.34, never flashes)
          const alpha = Math.sin(t * Math.PI) * 0.34;
          const [r, g, bl] = hexToRgb(b.color);
          ctx.fillStyle = `rgba(${r},${g},${bl},1)`;

          for (const sp of b.sparks) {
            const dist = b.maxRadius * easeOut * sp.speed;
            const sx = b.x + Math.cos(sp.angle) * dist;
            const sy = b.y + Math.sin(sp.angle) * dist + t * t * 14;
            ctx.globalAlpha = alpha;
            ctx.beginPath();
            ctx.arc(sx, sy, sp.size * (1 - t * 0.35), 0, Math.PI * 2);
            ctx.fill();
          }
        }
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
  }, [activeEffectId, density, isRunning]);

  // Auto-removed completely when no festival date is active
  if (!activeEffectId) {
    return null;
  }

  const festivalName = ALL_SEASONAL_EFFECTS[activeEffectId].name;
  const buttonLabel = isRunning ? `Pause ${festivalName} effect` : `Play ${festivalName} effect`;

  return (
    <>
      <div
        ref={containerRef}
        className={styles.seasonalLayer}
        data-seasonal-effect={activeEffectId}
        aria-hidden="true"
      >
        <canvas ref={canvasRef} className={styles.canvas} />
      </div>
      {showToggle && !prefersReducedMotion && (
        <button
          type="button"
          className={`${styles.toggleButton} ${!isRunning ? styles.paused : ""}`}
          onClick={toggleEffect}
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
                <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
              </>
            ) : (
              <>
                <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" opacity="0.4" />
                <line x1="4" y1="4" x2="20" y2="20" />
              </>
            )}
          </svg>
        </button>
      )}
    </>
  );
};
