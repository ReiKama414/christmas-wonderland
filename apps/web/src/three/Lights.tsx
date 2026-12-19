import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { rng, type Doc3D } from '@cw/shared';
import { LIGHT_LEVELS, radiusAt, yAt } from './treeMath';
import { sceneTime } from '../store/editor3d';

export const PALETTES: Record<Doc3D['lights']['palette'], string[]> = {
  multi: ['#ff3b30', '#ffcc00', '#34c759', '#1e90ff', '#ff7ac8', '#ff9500'],
  warm: ['#ffd08a', '#ffc36b', '#ffe2b0'],
  cool: ['#d6ecff', '#a9d4ff', '#ffffff'],
  'red-green': ['#ff2a2a', '#2fd15a'],
  gold: ['#ffcf5a', '#ffe9a6'],
};

/** Points of one sagging string looped around the tree at level i. */
export function stringCurve(tree: Doc3D['tree'], level: number) {
  const u = LIGHT_LEVELS[level];
  const hooks = 9 + level * -1 + 2;
  const pts: THREE.Vector3[] = [];
  const N = hooks * 8;
  const twist = level * 0.7;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + twist;
    const local = (i % 8) / 8;
    const sag = Math.sin(local * Math.PI) * 0.09 * (tree.height / 3.1);
    // spiral slightly so the ring is not perfectly flat
    const uu = u + Math.sin(a) * 0.012;
    const r = radiusAt(tree, uu) * 0.98 + 0.025;
    pts.push(new THREE.Vector3(Math.sin(a) * r, yAt(tree, uu) - sag, Math.cos(a) * r));
  }
  return new THREE.CatmullRomCurve3(pts, true, 'centripetal');
}

function LightString({ tree, level, palette, blink, brightness, onClick, preview }: { tree: Doc3D['tree']; level: number; palette: string[]; blink: Doc3D['lights']['blink']; brightness: number; onClick?: (e: ThreeEvent<MouseEvent>) => void; preview?: boolean }) {
  const curve = useMemo(() => stringCurve(tree, level), [tree.height, tree.radius, level]);
  const bulbCount = useMemo(() => Math.round(curve.getLength() / 0.16), [curve]);
  const bulbs = useRef<THREE.InstancedMesh>(null);
  const halos = useRef<THREE.InstancedMesh>(null);
  const phases = useMemo(() => {
    const r = rng(level * 13 + 1);
    return Array.from({ length: bulbCount }, () => r() * Math.PI * 2);
  }, [bulbCount, level]);
  const colors = useMemo(() => Array.from({ length: bulbCount }, (_, i) => new THREE.Color(palette[(i + level) % palette.length])), [bulbCount, palette, level]);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    for (let i = 0; i < bulbCount; i++) {
      curve.getPointAt(i / bulbCount, p);
      const out = new THREE.Vector3(p.x, 0, p.z).normalize();
      q.setFromUnitVectors(new THREE.Vector3(0, -1, 0), out.multiplyScalar(0.6).add(new THREE.Vector3(0, -1, 0)).normalize());
      m.compose(p, q, new THREE.Vector3(1, 1, 1));
      bulbs.current?.setMatrixAt(i, m);
      m.compose(p, new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
      halos.current?.setMatrixAt(i, m);
    }
    if (bulbs.current) bulbs.current.instanceMatrix.needsUpdate = true;
    if (halos.current) halos.current.instanceMatrix.needsUpdate = true;
  }, [curve, bulbCount]);
  const tmp = useMemo(() => new THREE.Color(), []);
  useFrame((s) => {
    const t = sceneTime(s.clock.elapsedTime);
    for (let i = 0; i < bulbCount; i++) {
      let k = 1;
      if (blink === 'twinkle') k = 0.55 + 0.45 * Math.max(0, Math.sin(t * 2.1 + phases[i] * 3));
      else if (blink === 'chase') k = 0.25 + 0.75 * (Math.sin(t * 5 - i * 0.6) > 0.3 ? 1 : 0);
      else if (blink === 'breathe') k = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.4));
      tmp.copy(colors[i]).multiplyScalar((preview ? 0.6 : 2.4) * k * brightness);
      bulbs.current?.setColorAt(i, tmp);
      tmp.copy(colors[i]).multiplyScalar(0.55 * k * brightness);
      halos.current?.setColorAt(i, tmp);
    }
    if (bulbs.current?.instanceColor) bulbs.current.instanceColor.needsUpdate = true;
    if (halos.current?.instanceColor) halos.current.instanceColor.needsUpdate = true;
  });
  const haloTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.25, 'rgba(255,255,255,0.45)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }, []);
  const haloRef = useRef<THREE.Group>(null);
  useFrame(({ camera }) => {
    // billboard halos toward camera
    if (halos.current) {
      const m = new THREE.Matrix4();
      const p = new THREE.Vector3();
      const q = camera.quaternion;
      for (let i = 0; i < bulbCount; i++) {
        curve.getPointAt(i / bulbCount, p);
        m.compose(p, q, new THREE.Vector3(1, 1, 1));
        halos.current.setMatrixAt(i, m);
      }
      halos.current.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <group ref={haloRef}>
      <mesh onClick={onClick}>
        <tubeGeometry args={[curve, 320, 0.006, 5, true]} />
        <meshStandardMaterial color={preview ? '#f1d58a' : '#1c2a1a'} roughness={0.6} transparent={preview} opacity={preview ? 0.7 : 1} />
      </mesh>
      {/* invisible fat hit area to make tapping a string easy */}
      <mesh onClick={onClick} visible={false}>
        <tubeGeometry args={[curve, 120, 0.05, 5, true]} />
        <meshBasicMaterial />
      </mesh>
      <instancedMesh ref={bulbs} args={[undefined, undefined, bulbCount]} frustumCulled={false} onClick={onClick}>
        <capsuleGeometry args={[0.012, 0.022, 4, 8]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={halos} args={[undefined, undefined, bulbCount]} frustumCulled={false} raycast={() => null}>
        <planeGeometry args={[0.11, 0.11]} />
        <meshBasicMaterial map={haloTex} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

export function TreeLights({ tree, lights, hoverLevel, onToggle }: { tree: Doc3D['tree']; lights: Doc3D['lights']; hoverLevel: number | null; onToggle?: (level: number) => void }) {
  const palette = PALETTES[lights.palette];
  return (
    <group>
      {LIGHT_LEVELS.map((_, i) =>
        lights.levels[i] ? (
          <LightString key={i} tree={tree} level={i} palette={palette} blink={lights.blink} brightness={lights.brightness} onClick={(e) => { e.stopPropagation(); onToggle?.(i); }} />
        ) : hoverLevel === i ? (
          <LightString key={'p' + i} tree={tree} level={i} palette={palette} blink="steady" brightness={1} preview />
        ) : null,
      )}
    </group>
  );
}

/** A few real point lights so the bulbs actually illuminate nearby needles and ornaments. */
export function TreeGlow({ tree, lights, enabled, strength = 1 }: { tree: Doc3D['tree']; lights: Doc3D['lights']; enabled: boolean; strength?: number }) {
  const on = lights.levels.filter(Boolean).length;
  if (!enabled || on === 0) return null;
  const palette = PALETTES[lights.palette];
  const k = (on / 5) * lights.brightness * strength;
  return (
    <group>
      {[0.25, 0.55].map((u, i) => (
        <pointLight key={i} position={[0, yAt(tree, u), radiusAt(tree, u) * 0.6]} color={new THREE.Color(palette[i % palette.length]).lerp(new THREE.Color('#ffd9a0'), 0.55)} intensity={0.55 * k} distance={2.4} decay={1} />
      ))}
      <pointLight position={[0, yAt(tree, 0.4), 0]} color="#ffd9a0" intensity={0.8 * k} distance={3} decay={1} />
    </group>
  );
}

export function StarTopper({ tree, color = '#e7b93e' }: { tree: Doc3D['tree']; color?: string }) {
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 ? 0.075 : 0.18;
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 3 });
    g.center();
    return g;
  }, []);
  const ref = useRef<THREE.Mesh>(null);
  useFrame((s) => {
    if (ref.current) ref.current.rotation.y = Math.sin(sceneTime(s.clock.elapsedTime) * 0.5) * 0.3;
  });
  return (
    <group position={[0, tree.height + 0.08, 0]}>
      <mesh ref={ref} geometry={geo} castShadow>
        <meshStandardMaterial color={color} metalness={0.5} roughness={0.3} emissive={color} emissiveIntensity={0.55} />
      </mesh>
      <pointLight color="#ffe2a0" intensity={1.2} distance={1.6} />
    </group>
  );
}
