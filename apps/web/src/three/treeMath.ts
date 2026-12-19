import * as THREE from 'three';
import type { Doc3D } from '@cw/shared';

export type TreeParams = Doc3D['tree'];

export const FOLIAGE_BOTTOM = 0.34;
export const LIGHT_LEVELS = [0.1, 0.27, 0.44, 0.61, 0.77];

/** Height (y) of normalized foliage coordinate u (0 bottom → 1 top). */
export function yAt(t: TreeParams, u: number) {
  return FOLIAGE_BOTTOM + u * (t.height - FOLIAGE_BOTTOM - 0.08);
}

/** Outer envelope radius at u — a slightly convex fir silhouette. */
export function radiusAt(t: TreeParams, u: number) {
  const base = t.radius * Math.pow(Math.max(0, 1 - u), 0.9);
  const tuck = u < 0.05 ? 0.88 + (u / 0.05) * 0.12 : 1;
  return Math.max(0.02, base * tuck * (1 + 0.04 * Math.sin(u * Math.PI)));
}

/** World position of an ornament hang point, pushed so the ornament sits on (not inside) the foliage. */
export function ornamentPosition(t: TreeParams, u: number, theta: number, depth: number, out = new THREE.Vector3()) {
  // The cone widens below the hang point, so a flat ornament hung at radiusAt(u) sinks into the next tier down.
  // Hang it at the radius level with the ornament's middle, then out on the branch tips.
  const s = t.height / 3.1;
  const below = radiusAt(t, Math.max(0.05, u - (0.17 * s) / (t.height - FOLIAGE_BOTTOM)));
  const r = below * (1.04 - Math.min(0.6, depth) * 0.45) + 0.065 * s;
  return out.set(Math.sin(theta) * r, yAt(t, u), Math.cos(theta) * r);
}

/** Inverse: world point → (u, theta) on the tree. */
export function pointToTree(t: TreeParams, p: THREE.Vector3) {
  const u = THREE.MathUtils.clamp((p.y - FOLIAGE_BOTTOM) / (t.height - FOLIAGE_BOTTOM - 0.08), 0.02, 0.93);
  const theta = Math.atan2(p.x, p.z);
  return { u, theta };
}

/** Spread a candidate position away from existing ornaments (avoid obvious overlaps). */
export function resolveOverlap(t: TreeParams, u: number, theta: number, others: { u: number; theta: number; scale: number; id: string }[], selfScale = 1, selfId?: string) {
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  let cu = u,
    ct = theta;
  for (let iter = 0; iter < 8; iter++) {
    ornamentPosition(t, cu, ct, 0, p);
    let moved = false;
    for (const o of others) {
      if (o.id === selfId) continue;
      ornamentPosition(t, o.u, o.theta, 0, q);
      const minD = 0.13 * (selfScale + o.scale);
      const d = p.distanceTo(q);
      if (d < minD && d > 1e-4) {
        const push = (minD - d) / Math.max(0.15, radiusAt(t, cu));
        ct += Math.sign(Math.sin(ct - o.theta) || 1) * push * 0.8;
        cu += Math.sign(cu - o.u || 0.01) * (minD - d) * 0.15;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return { u: THREE.MathUtils.clamp(cu, 0.02, 0.93), theta: ct };
}
