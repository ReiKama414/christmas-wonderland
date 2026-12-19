import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { rng, type Doc3D } from '@cw/shared';
import { foliageFillTexture, frostedNeedleTexture, needleCardTexture, skirtTexture } from './textures';
import { FOLIAGE_BOTTOM, radiusAt, yAt } from './treeMath';
import { sceneTime } from '../store/editor3d';

interface Card {
  m: THREE.Matrix4;
  shade: number;
  frost: boolean;
  variant: number;
}

const up = new THREE.Vector3(0, 1, 0);

/** Generate fir branch cards: whorls of drooping branches, each built from crossed needle cards plus side shoots. */
function buildCards(t: Doc3D['tree'], density: number, seed = 7): Card[] {
  const r = rng(seed);
  const cards: Card[] = [];
  const whorls = Math.round(14 + t.tiers * 2.4 * density);
  const scale = t.height / 3.1;
  const cardLen = 0.36 * scale;
  const cardW = 0.26 * scale;
  const q = new THREE.Quaternion();
  const q2 = new THREE.Quaternion();
  const m = new THREE.Matrix4();
  const dir = new THREE.Vector3();
  const side = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const s = new THREE.Vector3(cardW, cardLen, 1);

  const place = (origin: THREE.Vector3, d: THREE.Vector3, len: number, roll: number, shadeV: number, widthMul = 1) => {
    // card +Y along d, card normal ≈ up-ish rotated by roll around d
    side.crossVectors(d, up);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    normal.crossVectors(side, d).normalize();
    const basis = new THREE.Matrix4().makeBasis(side, d, normal);
    q.setFromRotationMatrix(basis);
    q2.setFromAxisAngle(d, roll);
    q.premultiply(q2);
    s.set(cardW * widthMul, len, 1);
    pos.copy(origin).addScaledVector(d, len / 2);
    m.compose(pos, q, s);
    // light pools on the lower boughs; the crown falls away into shade, as in the video
    const lift = 1 - 0.78 * Math.pow(THREE.MathUtils.clamp((origin.y - FOLIAGE_BOTTOM) / (t.height - FOLIAGE_BOTTOM), 0, 1), 1.35);
    cards.push({ m: m.clone(), shade: shadeV * lift, frost: r() < t.frost * 0.85 && d.y > -0.6, variant: Math.floor(r() * 2) });
  };

  for (let w = 0; w < whorls; w++) {
    const u = Math.pow(w / (whorls - 1), 0.92) * 0.97;
    const y = yAt(t, u);
    const R = radiusAt(t, u);
    const nBranches = Math.max(4, Math.round((5 + R * 15) * density));
    const offset = r() * Math.PI * 2;
    const slim = THREE.MathUtils.clamp(0.3 + R / (0.75 * scale), 0.42, 1); // narrow sprays near the top keep the crown pointed
    const droop = THREE.MathUtils.lerp(0.42, -0.25, u) + (r() - 0.5) * 0.12;
    for (let b = 0; b < nBranches; b++) {
      const theta = offset + (b / nBranches) * Math.PI * 2 + (r() - 0.5) * 0.25;
      const L = R * (0.8 + r() * 0.26);
      const dr = droop + (r() - 0.5) * 0.15;
      dir.set(Math.sin(theta) * Math.cos(dr), -Math.sin(dr), Math.cos(theta) * Math.cos(dr)).normalize();
      const origin = new THREE.Vector3(0, y + (r() - 0.5) * 0.05, 0);
      const step = cardLen * 0.62;
      let sPos = Math.max(0, L * 0.18);
      let segIdx = 0;
      while (sPos < L) {
        const o = origin.clone().addScaledVector(dir, sPos);
        const len = Math.min(cardLen, L - sPos + cardLen * 0.3) * (0.55 + 0.45 * slim);
        const outer = sPos / L;
        const sh = 0.62 + outer * 0.42 + (r() - 0.5) * 0.16;
        const jitter = dir.clone().add(new THREE.Vector3((r() - 0.5) * 0.18, (r() - 0.5) * 0.14 - outer * 0.08, (r() - 0.5) * 0.18)).normalize();
        place(o, jitter, len, (r() - 0.5) * 0.5, sh, slim);
        place(o, jitter, len * 0.92, Math.PI / 2 + (r() - 0.5) * 0.4, sh * 0.9, 0.8 * slim);
        // side shoots fill the gaps between branches
        if (segIdx % 1 === 0 && outer > 0.25 && r() < 0.85 * density) {
          for (const sgn of [-1, 1]) {
            if (r() < 0.35) continue;
            const sideDir = dir.clone().applyAxisAngle(up, sgn * (0.6 + r() * 0.35));
            sideDir.y -= 0.08 + r() * 0.1;
            sideDir.normalize();
            place(o, sideDir, len * 0.75, (r() - 0.5) * 0.6, sh * 0.95, 0.85 * slim);
          }
        }
        sPos += step;
        segIdx++;
      }
    }
  }
  // outer shell, built tier by tier as in the video: each tier is a skirt of drooping sprays whose tips stand out
  // and catch the light, over a recessed band in the shadow of the tier above. Sprays face outward, so branches
  // that point at the camera no longer leave a bald, smooth patch.
  const nTiers = Math.max(6, Math.round((t.tiers + 3) * Math.min(1.25, Math.max(0.8, t.height / 3.1))));
  const subRows = density > 1.1 ? 4 : 3;
  for (let k = 0; k < nTiers; k++) {
    for (let sr = 0; sr < subRows; sr++) {
      const f = sr / (subRows - 1); // 0 recessed top of the tier → 1 its tips
      const u = 0.02 + ((k + 1 - f * 0.85) / nTiers) * 0.9;
      const R = radiusAt(t, u);
      const tierSpan = (t.height - FOLIAGE_BOTTOM) / nTiers;
      const len = Math.min(cardLen * 1.05, tierSpan * 1.35, 0.1 * scale + R * 0.34);
      const slim = THREE.MathUtils.clamp(0.3 + R / (0.75 * scale), 0.42, 1);
      const n = Math.max(6, Math.round((R * Math.PI * 2) / (cardW * slim * 0.6)));
      const off = r() * Math.PI * 2;
      const tone = 0.5 + 0.62 * Math.pow(f, 1.4);
      for (let q = 0; q < n; q++) {
        const theta = off + ((q + r() * 0.5) / n) * Math.PI * 2;
        const out = 0.62 + r() * 0.4 + f * 0.25;
        const lean = (r() - 0.5) * 0.9;
        dir.set(Math.sin(theta) * out + Math.cos(theta) * lean, -0.72 + f * 0.18, Math.cos(theta) * out - Math.sin(theta) * lean).normalize();
        const rr = Math.max(0.01, R * (0.7 + r() * 0.1 + 0.2 * f) - out * len * 0.7);
        place(new THREE.Vector3(Math.sin(theta) * rr, yAt(t, u) + len * 0.45 + (r() - 0.5) * tierSpan * 0.7 + Math.sin(theta * 3 + k * 1.7) * tierSpan * 0.25, Math.cos(theta) * rr), dir, len, (r() - 0.5) * 0.7, tone * (0.85 + r() * 0.3), 1.12 * slim);
      }
    }
  }
  // crown: one slim leader, ending just under the topper
  const topY = yAt(t, 0.97);
  for (let k = 0; k < 5; k++) {
    const d = new THREE.Vector3((r() - 0.5) * 0.1, 1, (r() - 0.5) * 0.1).normalize();
    place(new THREE.Vector3(0, topY - 0.16 * scale, 0), d, 0.3 * scale, (k / 5) * Math.PI, 0.95, 0.42);
  }
  return cards;
}

function CardMesh({ cards, map, color, castShadow }: { cards: Card[]; map: THREE.Texture; color: string; castShadow: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const mat = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({
        map,
        // needle highlights take the needle colour: a white sheen reflecting moonlight turned the fir grey-blue
        specularColor: new THREE.Color(color),
        specularIntensity: 0.6,
        alphaTest: 0.36,
        alphaToCoverage: true,
        side: THREE.DoubleSide,
        roughness: 0.78,
        metalness: 0,
        color,
        // faint self-light keeps downward-facing cards from going pure black
        emissive: new THREE.Color(color).multiplyScalar(0.12),
      });
    // cards seen edge-on smear their texture into streaks; fade them out so only face-on needles show
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <alphatest_fragment>',
        'diffuseColor.a *= smoothstep(0.12, 0.42, abs(dot(normalize(vNormal), normalize(vViewPosition))));\n#include <alphatest_fragment>',
      );
    };
    m.customProgramCacheKey = () => 'needle-card-grazing-fade-2';
    return m;
  }, [map]);
  const depthMat = useMemo(() => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.42 }), [map]);
  useLayoutEffect(() => {
    mat.color.set(color);
    mat.emissive.set(color).multiplyScalar(0.12);
  }, [color, mat]);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const c = new THREE.Color();
    cards.forEach((card, i) => {
      mesh.setMatrixAt(i, card.m);
      c.setScalar(card.shade);
      mesh.setColorAt(i, c);
    });
    mesh.count = cards.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [cards]);
  return <instancedMesh ref={ref} args={[geo, mat, Math.max(1, cards.length)]} castShadow={castShadow} receiveShadow customDepthMaterial={depthMat} frustumCulled={false} />;
}

export function Tree({ tree, needleScale, shadows }: { tree: Doc3D['tree']; needleScale: number; shadows: boolean }) {
  const density = tree.density * needleScale;
  const cards = useMemo(() => buildCards(tree, density), [tree.height, tree.radius, tree.tiers, tree.frost, density]);
  const groups = useMemo(() => {
    const g: Record<string, Card[]> = { n0: [], n1: [], f0: [], f1: [] };
    for (const c of cards) g[(c.frost ? 'f' : 'n') + c.variant].push(c);
    return g;
  }, [cards]);
  const n0 = needleCardTexture(0);
  const n1 = needleCardTexture(1);
  const f0 = frostedNeedleTexture(0);
  const f1 = frostedNeedleTexture(1);
  const sway = useRef<THREE.Group>(null);
  useFrame((s) => {
    if (sway.current) sway.current.rotation.z = Math.sin(sceneTime(s.clock.elapsedTime) * 0.6) * 0.0035;
  });

  const innerGeo = useMemo(() => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 20; i++) {
      const u = i / 20;
      pts.push(new THREE.Vector2(radiusAt(tree, u) * 0.72, yAt(tree, u) - 0.05));
    }
    return new THREE.LatheGeometry(pts, 28);
  }, [tree.height, tree.radius]);

  return (
    <group ref={sway}>
      {/* trunk */}
      <mesh position={[0, tree.height * 0.42, 0]} castShadow={shadows}>
        <cylinderGeometry args={[0.035, 0.09, tree.height * 0.84, 10]} />
        <meshStandardMaterial color="#4a3020" roughness={0.95} />
      </mesh>
      {/* inner foliage volume so gaps read as deeper needles, not wall or a dark hole */}
      <mesh geometry={innerGeo}>
        <meshStandardMaterial color={new THREE.Color(tree.needleColor).multiplyScalar(0.5)} map={foliageFillTexture()} roughness={1} side={THREE.DoubleSide} />
      </mesh>
      <CardMesh cards={groups.n0} map={n0} color={tree.needleColor} castShadow={shadows} />
      <CardMesh cards={groups.n1} map={n1} color={tree.needleColor} castShadow={shadows} />
      {groups.f0.length > 0 && <CardMesh cards={groups.f0} map={f0} color={tree.needleColor} castShadow={shadows} />}
      {groups.f1.length > 0 && <CardMesh cards={groups.f1} map={f1} color={tree.needleColor} castShadow={shadows} />}
    </group>
  );
}

export function TreeSkirt({ color, radius }: { color: string; radius: number }) {
  const geo = useMemo(() => {
    const pts: THREE.Vector2[] = [];
    const R = Math.max(0.7, radius * 0.72);
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      pts.push(new THREE.Vector2(0.12 + t * R, 0.16 - t * t * 0.13));
    }
    const g = new THREE.LatheGeometry(pts, 64);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i);
      const a = Math.atan2(x, z);
      const rr = Math.hypot(x, z);
      p.setY(i, p.getY(i) + Math.sin(a * 11) * 0.025 * (rr / R));
    }
    g.computeVertexNormals();
    return g;
  }, [radius]);
  return (
    <group>
      <mesh geometry={geo} receiveShadow castShadow>
        <meshStandardMaterial map={skirtTexture(color)} color={color} roughness={0.85} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.1, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.22, 0.2, 16]} />
        <meshStandardMaterial color="#7a1a1a" roughness={0.6} />
      </mesh>
    </group>
  );
}

export function treeFoliageBottom() {
  return FOLIAGE_BOTTOM;
}
