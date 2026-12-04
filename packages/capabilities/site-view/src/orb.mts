import type { OrbState } from './types.mts';

interface OrbSpreadConfig {
  spread: number;
  speed: number;
  goldAlpha: number;
  bronzeAlpha: number;
  navyAlpha: number;
}

function fillRadialGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rOuter: number,
  rgb: string,
  alphaMax: number,
): void {
  const safeRadius = Math.max(1, rOuter);
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, safeRadius);
  gradient.addColorStop(0, `rgba(${rgb}, ${alphaMax.toFixed(3)})`);
  gradient.addColorStop(0.55, `rgba(${rgb}, ${(alphaMax * 0.45).toFixed(3)})`);
  gradient.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, safeRadius, 0, Math.PI * 2);
  ctx.fill();
}

function resolveOrbSpread(orbState: OrbState, t: number): OrbSpreadConfig {
  let config: OrbSpreadConfig = {
    spread: 0.22,
    speed: 0.7,
    goldAlpha: 0.34,
    bronzeAlpha: 0.26,
    navyAlpha: 0.16,
  };
  switch (orbState) {
    case 'listening': {
      config = {
        spread: 0.15,
        speed: 1.4,
        goldAlpha: 0.22,
        bronzeAlpha: 0.18,
        navyAlpha: 0.38,
      };
      break;
    }
    case 'thinking': {
      config = {
        spread: 0.32,
        speed: 2.1,
        goldAlpha: 0.44,
        bronzeAlpha: 0.34,
        navyAlpha: 0.22,
      };
      break;
    }
    case 'speaking': {
      const wave = Math.sin(t * 5) * 0.08;
      config = {
        spread: 0.34 + wave,
        speed: 1.8,
        goldAlpha: 0.52,
        bronzeAlpha: 0.45,
        navyAlpha: 0.16,
      };
      break;
    }
    default: {
      break;
    }
  }
  return config;
}

function syncCanvasResolution(
  canvas: HTMLCanvasElement,
  rect: DOMRect,
  dpr: number,
): void {
  const targetW = Math.round(rect.width * dpr);
  const targetH = Math.round(rect.height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
}

function renderOrbClouds(
  ctx: CanvasRenderingContext2D,
  rect: DOMRect,
  dpr: number,
  orbState: OrbState,
  timeMs: number,
): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const w = rect.width;
  const h = rect.height;
  const cx = w / 2;
  const cy = h / 2;
  const maxR = Math.min(w, h) * 0.48;
  const t = timeMs / 1000;
  const cfg = resolveOrbSpread(orbState, t);

  ctx.clearRect(0, 0, w, h);

  const clouds = [
    { rgb: '200, 155, 94', offset: 0, alpha: cfg.goldAlpha },
    { rgb: '181, 130, 59', offset: 2.1, alpha: cfg.bronzeAlpha },
    { rgb: '20, 33, 61', offset: 4.2, alpha: cfg.navyAlpha },
  ];

  for (const cloud of clouds) {
    const ang = t * cfg.speed + cloud.offset;
    const ox = Math.cos(ang) * maxR * cfg.spread;
    const oy = Math.sin(ang) * maxR * cfg.spread;
    fillRadialGlow(ctx, cx + ox, cy + oy, maxR * 0.76, cloud.rgb, cloud.alpha);
  }
}

/** Renders the O3 Nebulosa de Dos Voces orb strictly using Nhiko's native palette. */
export function drawNebulaOrbFrame(
  canvas: HTMLCanvasElement,
  orbState: OrbState,
  timeMs: number,
): void {
  const rect = canvas.getBoundingClientRect();
  const ctx = canvas.getContext('2d');
  if (rect.width > 0 && rect.height > 0 && ctx) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    syncCanvasResolution(canvas, rect, dpr);
    renderOrbClouds(ctx, rect, dpr, orbState, timeMs);
  }
}
