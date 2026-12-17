import type { Quality } from '@cw/shared';

export const isTouch = () => typeof window !== 'undefined' && (navigator.maxTouchPoints > 0 || 'ontouchstart' in window);
export const isMobile = () => typeof window !== 'undefined' && (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || Math.min(screen.width, screen.height) < 600);

/** Pick a safe default rendering tier. Mobile never starts on desktop-heavy settings. */
export function detectQuality(): Quality {
  if (typeof window === 'undefined') return 'medium';
  const params = new URLSearchParams(location.search);
  const forced = params.get('quality');
  if (forced === 'low' || forced === 'medium' || forced === 'high' || forced === 'ultra') return forced;
  const mem = (navigator as any).deviceMemory as number | undefined;
  const cores = navigator.hardwareConcurrency || 4;
  if (isMobile()) return mem && mem >= 6 && cores >= 8 ? 'medium' : 'low';
  if ((mem && mem <= 4) || cores <= 4) return 'medium';
  return 'high';
}

export interface QualityProfile {
  dpr: [number, number];
  shadows: boolean;
  shadowMapSize: number;
  post: boolean;
  bloom: boolean;
  needleScale: number; // multiplier on foliage card count
  snowCount: number;
  antialias: boolean;
  dof: boolean;
}

export const QUALITY: Record<Quality, QualityProfile> = {
  low: { dpr: [1, 1], shadows: false, shadowMapSize: 512, post: false, bloom: false, needleScale: 0.45, snowCount: 120, antialias: false, dof: false },
  medium: { dpr: [1, 1.5], shadows: true, shadowMapSize: 1024, post: true, bloom: true, needleScale: 0.7, snowCount: 300, antialias: true, dof: false },
  high: { dpr: [1, 2], shadows: true, shadowMapSize: 2048, post: true, bloom: true, needleScale: 1, snowCount: 600, antialias: true, dof: true },
  ultra: { dpr: [1.5, 2], shadows: true, shadowMapSize: 4096, post: true, bloom: true, needleScale: 1.35, snowCount: 1000, antialias: true, dof: true },
};

/** Max export edge allowed on this device (pixels). */
export function maxExportEdge(): number {
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl2') || c.getContext('webgl');
  const maxTex = gl ? (gl.getParameter(gl.MAX_TEXTURE_SIZE) as number) : 4096;
  const mem = (navigator as any).deviceMemory as number | undefined;
  let cap = 3840;
  if (isMobile()) cap = mem && mem >= 6 ? 2560 : 1920;
  else if (mem && mem <= 4) cap = 2560;
  return Math.min(cap, maxTex);
}
