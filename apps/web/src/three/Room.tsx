import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import { rng, type Doc3D, type Gift3D } from '@cw/shared';
import { brickTexture, fabricTexture, floorTexture, giftPaperTexture, needleCardTexture, persianRugTexture, roundRugTexture, velvetTexture, wallpaperTexture, windowViewTexture } from './textures';
import { sceneTime } from '../store/editor3d';

export const ROOM = {
  backZ: -2.2,
  width: 10,
  height: 4.4,
  window: { x: -2.75, y: 1.78, w: 1.45, h: 1.75 },
  fireplace: { x: 2.75, w: 1.95, depth: 0.5, mantelY: 1.2 },
  // measured from the video: the mantel sits at about two thirds of the tree's height
  referenceFireplace: { mantelY: 1.72, openW: 1.16, openH: 1.22 },
};

// ------------------------------------------------------------------ shell
function Walls({ room }: { room: Doc3D['room'] }) {
  const wallTex = wallpaperTexture(room.wallpaper, room.wallColor);
  const { backZ, width, height, window: win } = ROOM;
  const mats = useMemo(() => {
    const m = (rx: number, ry: number) => {
      const t = wallTex.clone();
      t.needsUpdate = true;
      t.repeat.set(rx, ry);
      return new THREE.MeshStandardMaterial({ map: t, roughness: 0.92 });
    };
    return { m };
  }, [wallTex]);
  // back wall made of 4 panels around the window opening
  const L = -width / 2,
    R = width / 2;
  const wl = win.x - win.w / 2,
    wr = win.x + win.w / 2,
    wb = win.y - win.h / 2,
    wt = win.y + win.h / 2;
  const panels: [number, number, number, number][] = [
    [L, wl, 0, height],
    [wr, R, 0, height],
    [wl, wr, 0, wb],
    [wl, wr, wt, height],
  ];
  const ppm = 1 / 1.25; // texture repeats per metre
  return (
    <group>
      {panels.map(([x0, x1, y0, y1], i) => (
        <mesh key={i} position={[(x0 + x1) / 2, (y0 + y1) / 2, backZ]} receiveShadow material={mats.m((x1 - x0) * ppm, (y1 - y0) * ppm)}>
          <planeGeometry args={[x1 - x0, y1 - y0]} />
        </mesh>
      ))}
      {/* side walls */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * width) / 2, height / 2, 1.5]} rotation={[0, -s * Math.PI / 2, 0]} receiveShadow material={mats.m(7.5 * ppm, height * ppm)}>
          <planeGeometry args={[7.5, height]} />
        </mesh>
      ))}
      {/* ceiling */}
      <mesh position={[0, height, 1.5]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[width, 7.5]} />
        <meshStandardMaterial color="#efe6d2" roughness={1} />
      </mesh>
      {/* skirting board + chair rail + crown moulding */}
      {[
        [0.09, 0.18, 0.04, '#5a2e1c'],
        [0.92, 0.05, 0.03, '#7a4a2c'],
        [height - 0.06, 0.12, 0.06, '#efe2c4'],
      ].map(([y, h, d, c], i) => (
        <mesh key={i} position={[0, y as number, backZ + (d as number) / 2]} castShadow receiveShadow>
          <boxGeometry args={[width, h as number, d as number]} />
          <meshStandardMaterial color={c as string} roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

function Floor({ room }: { room: Doc3D['room'] }) {
  const t = floorTexture(room.floor);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 1.5]} receiveShadow>
        <planeGeometry args={[ROOM.width, 7.5]} />
        <meshStandardMaterial map={t} roughness={0.55} metalness={0.02} envMapIntensity={0.35} />
      </mesh>
      {room.rug === 'persian' && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0.55]} receiveShadow>
          <planeGeometry args={[4.4, 3.0]} />
          <meshStandardMaterial map={persianRugTexture()} roughness={0.95} />
        </mesh>
      )}
      {room.rug === 'round' && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0.4]} receiveShadow>
          <circleGeometry args={[1.8, 64]} />
          <meshStandardMaterial map={roundRugTexture()} roughness={0.95} />
        </mesh>
      )}
    </group>
  );
}

// ------------------------------------------------------------------ window
function SnowOutside({ count }: { count: number }) {
  const ref = useRef<THREE.Points>(null);
  const { win } = { win: ROOM.window };
  const data = useMemo(() => {
    const r = rng(42);
    const pos = new Float32Array(count * 3);
    const speed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = win.x + (r() - 0.5) * (win.w + 0.6);
      pos[i * 3 + 1] = win.y + (r() - 0.5) * (win.h + 0.4);
      pos[i * 3 + 2] = ROOM.backZ - 0.15 - r() * 0.9;
      speed[i] = 0.15 + r() * 0.25;
    }
    return { pos, speed };
  }, [count]);
  useFrame((s, dt) => {
    const p = ref.current?.geometry.attributes.position as THREE.BufferAttribute | undefined;
    if (!p) return;
    const t = sceneTime(s.clock.elapsedTime);
    const top = win.y + win.h / 2 + 0.2,
      bottom = win.y - win.h / 2 - 0.2;
    for (let i = 0; i < count; i++) {
      let y = p.getY(i) - data.speed[i] * Math.min(dt, 0.05);
      if (y < bottom) y = top;
      p.setY(i, y);
      p.setX(i, data.pos[i * 3] + Math.sin(t * 0.8 + i) * 0.04);
    }
    p.needsUpdate = true;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[data.pos.slice(), 3]} />
      </bufferGeometry>
      <pointsMaterial color="#ffffff" size={0.028} transparent opacity={0.9} depthWrite={false} />
    </points>
  );
}

function Window({ room }: { room: Doc3D['room'] }) {
  const { x, y, w, h } = ROOM.window;
  const z = ROOM.backZ;
  const frame = '#5b3420';
  const view = windowViewTexture(room.timeOfDay);
  const bar = (px: number, py: number, bw: number, bh: number, d = 0.08) => (
    <mesh position={[px, py, z + d / 2 - 0.02]} castShadow>
      <boxGeometry args={[bw, bh, d]} />
      <meshStandardMaterial color={frame} roughness={0.55} />
    </mesh>
  );
  return (
    <group>
      {/* outdoor backdrop */}
      <mesh position={[x, y, z - 1.25]}>
        <planeGeometry args={[w * 1.9, h * 1.7]} />
        <meshBasicMaterial map={view} toneMapped={false} />
      </mesh>
      {room.snowOutside && <SnowOutside count={140} />}
      {/* reveal (recess) */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[x + (s * w) / 2, y, z - 0.12]} rotation={[0, (-s * Math.PI) / 2, 0]}>
          <planeGeometry args={[0.24, h]} />
          <meshStandardMaterial color="#e9dcc0" />
        </mesh>
      ))}
      <mesh position={[x, y - h / 2, z - 0.12]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w, 0.24]} />
        <meshStandardMaterial color="#e9dcc0" />
      </mesh>
      {/* frame & mullions */}
      {bar(x, y + h / 2, w + 0.16, 0.1)}
      {bar(x, y - h / 2, w + 0.3, 0.12, 0.16)}
      {bar(x - w / 2, y, 0.1, h)}
      {bar(x + w / 2, y, 0.1, h)}
      {bar(x, y, 0.06, h, 0.05)}
      {bar(x, y + h * 0.08, w, 0.06, 0.05)}
      {/* glass */}
      <mesh position={[x, y, z - 0.03]}>
        <planeGeometry args={[w, h]} />
        <meshPhysicalMaterial color="#cfe0ff" transparent opacity={0.08} roughness={0.05} metalness={0} />
      </mesh>
    </group>
  );
}

// Tie-back drape: pleated at the rod, swept outward in a smooth arc to a gold tie-back, then falling in a
// narrow, gently flaring column to the floor. Folds deepen where the cloth is bunched.
const DRAPE = { w: 1.0, h: 3.06, top: 3.0, tieY: 1.38, waist: 0.3, hem: 0.58 };

function drapeWidth(v: number, vt: number) {
  const { waist, hem } = DRAPE;
  if (v >= vt) return waist + (1 - waist) * Math.pow((v - vt) / (1 - vt), 0.72);
  return waist + (hem - waist) * Math.pow((vt - v) / vt, 0.85);
}

function drapeGeometry() {
  const { w: cw, h: ch, top, tieY } = DRAPE;
  const vt = (tieY - (top - ch)) / ch;
  const g = new THREE.PlaneGeometry(cw, ch, 72, 90);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const nx = (p.getX(i) + cw / 2) / cw; // 0 = outer edge (stays on the wall line), 1 = inner edge
    const v = (p.getY(i) + ch / 2) / ch; // 0 hem → 1 rod
    const k = drapeWidth(v, vt);
    const bunch = 1 - k; // 0 flat … 0.7 tightly gathered
    const near = Math.exp(-Math.pow((v - vt) / 0.05, 2)); // right at the tie-back
    // two fold frequencies with a slow drift so the pleats don't read as stripes
    const ph = nx * Math.PI * 2 * 6 + Math.sin(v * 5.3) * 0.5;
    const fold = Math.sin(ph) * 0.75 + Math.sin(ph * 2.03 + 1.7) * 0.25;
    const amp = 0.03 + 0.07 * bunch;
    p.setX(i, -cw / 2 + nx * cw * k);
    // cloth billows forward a little around the tie-back and toward the inner edge of the swag
    p.setZ(i, fold * amp + 0.06 * near + 0.05 * bunch * nx);
  }
  g.computeVertexNormals();
  return g;
}

function valanceGeometry(width: number) {
  const swags = 3;
  const g = new THREE.PlaneGeometry(width, 1, 260, 18);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const nx = (p.getX(i) + width / 2) / width;
    const t = 0.5 - p.getY(i); // 0 top → 1 bottom edge
    const f = (nx * swags) % 1;
    const sag = Math.sin(Math.PI * f); // swag hangs lowest mid-way, gathered up at the joints
    const depth = 0.34 + 0.2 * sag;
    const pleat = (Math.sin(nx * Math.PI * 2 * 22) * 0.7 + Math.sin(nx * Math.PI * 2 * 45 + 1.3) * 0.3) * 0.036 * (1 - t * 0.45);
    p.setY(i, -t * depth);
    // heavy cloth: the swag bellies forward and tucks back under at the hem
    p.setZ(i, pleat + (0.05 + 0.13 * sag) * Math.sin(Math.PI * Math.min(t * 1.08, 1)));
  }
  g.computeVertexNormals();
  return g;
}

function Curtains({ color }: { color: string }) {
  const { x, w } = ROOM.window;
  const z = ROOM.backZ + 0.14;
  const tex = velvetTexture();
  const geo = useMemo(drapeGeometry, []);
  const valW = w + 1.7;
  const val = useMemo(() => valanceGeometry(valW), [valW]);
  const mat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        map: tex,
        color,
        roughness: 0.82,
        sheen: 1,
        sheenRoughness: 0.42,
        sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffc09a'), 0.08),
        // velvet: highlights take the pile's colour, so cool moonlight does not grey the red
        specularColor: new THREE.Color(color),
        specularIntensity: 0.5,
        side: THREE.DoubleSide,
      }),
    [tex, color],
  );
  const { w: cw, h: ch, top, tieY, waist } = DRAPE;
  const left = x - w / 2 - 0.28;
  const right = x + w / 2 + 0.28;
  const gold = <meshStandardMaterial color="#d4a72c" metalness={0.6} roughness={0.32} />;
  return (
    <group>
      <mesh geometry={geo} material={mat} position={[left, top - ch / 2, z]} castShadow receiveShadow />
      <mesh geometry={geo} material={mat} position={[right, top - ch / 2, z]} scale={[-1, 1, 1]} castShadow receiveShadow />
      {/* gathered, scalloped valance in front of the drapes */}
      <mesh geometry={val} material={mat} position={[x, top + 0.02, z + 0.1]} castShadow />
      {/* brass rod with finials */}
      <mesh position={[x, top + 0.06, z + 0.04]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.025, 0.025, w + 1.9, 12]} />
        {gold}
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[x + s * (w / 2 + 0.98), top + 0.06, z + 0.04]}>
          <sphereGeometry args={[0.055, 16, 12]} />
          {gold}
        </mesh>
      ))}
      {/* gold tie-backs: a band wrapped round the gathered waist, hooked to a rosette on the wall */}
      {[
        [left, 1],
        [right, -1],
      ].map(([px, s]) => {
        const half = (cw * waist) / 2;
        const cx = px + s * (-cw / 2 + half);
        return (
          <group key={s}>
            <mesh position={[cx, tieY, z + 0.06]} rotation={[Math.PI / 2, 0, 0]} scale={[half * 0.84, 0.12, 0.13]}>
              <torusGeometry args={[1, 0.24, 10, 40]} />
              {gold}
            </mesh>
            <mesh position={[px - s * (cw / 2 + 0.02), tieY, ROOM.backZ + 0.03]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.055, 0.055, 0.05, 20]} />
              {gold}
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

// ------------------------------------------------------------------ furniture
function Sofa({ color }: { color: string }) {
  const tex = fabricTexture(color);
  const mat = useMemo(() => new THREE.MeshPhysicalMaterial({ map: tex, color, roughness: 0.8, sheen: 0.8, sheenColor: new THREE.Color(color).multiplyScalar(1.5), specularColor: new THREE.Color(color), specularIntensity: 0.5 }), [tex, color]);
  const wood = <meshStandardMaterial color="#3a2216" roughness={0.5} />;
  return (
    <group position={[-2.95, 0, -0.35]} rotation={[0, 0.5, 0]}>
      <RoundedBox args={[1.9, 0.42, 0.9]} radius={0.12} position={[0, 0.38, 0]} material={mat} castShadow receiveShadow />
      <RoundedBox args={[1.9, 0.75, 0.24]} radius={0.12} position={[0, 0.82, -0.36]} material={mat} castShadow />
      {[-1, 1].map((s) => (
        <RoundedBox key={s} args={[0.26, 0.62, 0.92]} radius={0.12} position={[s * 0.92, 0.6, 0]} material={mat} castShadow />
      ))}
      {[-0.42, 0.42].map((x) => (
        <RoundedBox key={x} args={[0.82, 0.16, 0.7]} radius={0.07} position={[x, 0.66, 0.05]} material={mat} castShadow />
      ))}
      {[-0.85, 0.85].map((x) =>
        [-0.35, 0.35].map((z) => (
          <mesh key={x + ':' + z} position={[x, 0.08, z]} castShadow>
            <cylinderGeometry args={[0.035, 0.025, 0.16, 8]} />
            {wood}
          </mesh>
        )),
      )}
      {/* plaid throw pillow */}
      <RoundedBox args={[0.42, 0.4, 0.14]} radius={0.06} position={[0.55, 0.92, -0.18]} rotation={[-0.25, 0, 0.12]} castShadow>
        <meshStandardMaterial map={giftPaperTexture('#1f4d3a', 'plaid')} roughness={0.9} />
      </RoundedBox>
    </group>
  );
}

const FIRE_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const FIRE_FRAG = /* glsl */ `
uniform float uTime; uniform float uIntensity; uniform float uSeed; varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float v=0.0; float a=0.5; for(int i=0;i<5;i++){ v+=a*noise(p); p*=2.03; a*=0.5; } return v; }
void main(){
  vec2 uv = vUv; uv.x = (uv.x - 0.5) * 2.0;
  float t = uTime * 1.6 + uSeed * 10.0;
  float n = fbm(vec2(uv.x * 2.2, uv.y * 2.6 - t));
  float shape = 1.0 - smoothstep(0.0, 1.0, abs(uv.x) * (1.2 + uv.y * 1.8) / max(0.05, 1.0 - uv.y * 0.9));
  float flame = shape * (n * 1.35 - uv.y * 0.95) * 1.9;
  flame = clamp(flame, 0.0, 1.0);
  vec3 col = mix(vec3(0.9, 0.18, 0.02), vec3(1.0, 0.62, 0.12), smoothstep(0.15, 0.6, flame));
  col = mix(col, vec3(1.0, 0.93, 0.7), smoothstep(0.65, 0.95, flame));
  gl_FragColor = vec4(col * (1.2 + uIntensity), flame * smoothstep(0.0, 0.08, vUv.y));
}`;

function Fire({ intensity }: { intensity: number }) {
  const mats = useMemo(
    () =>
      [0, 1, 2].map(
        (i) =>
          new THREE.ShaderMaterial({
            vertexShader: FIRE_VERT,
            fragmentShader: FIRE_FRAG,
            uniforms: { uTime: { value: 0 }, uIntensity: { value: intensity }, uSeed: { value: i * 0.37 } },
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            toneMapped: false,
          }),
      ),
    [],
  );
  const embers = useMemo(() => {
    const r = rng(31);
    return Array.from({ length: 26 }, (_, i) => ({ x: (r() - 0.5) * 0.74, y: 0.035 + r() * 0.03, z: (r() - 0.5) * 0.2, s: 0.022 + r() * 0.022, a: r() * 3, hot: i % 3 !== 0 }));
  }, []);
  const light = useRef<THREE.PointLight>(null);
  useFrame((s) => {
    const t = sceneTime(s.clock.elapsedTime);
    mats.forEach((m) => {
      m.uniforms.uTime.value = t;
      m.uniforms.uIntensity.value = intensity;
    });
    if (light.current) light.current.intensity = intensity * (5.5 + Math.sin(t * 9.1) * 0.8 + Math.sin(t * 13.7) * 0.6 + Math.sin(t * 3.3) * 0.5);
  });
  if (intensity <= 0) return null;
  return (
    <group>
      {mats.map((m, i) => (
        <mesh key={i} material={m} position={[(i - 1) * 0.2, i === 1 ? 0.45 : 0.38, (i % 2) * 0.05]} rotation={[0, (i - 1) * 0.3, 0]}>
          <planeGeometry args={[0.72, i === 1 ? 0.78 : 0.64]} />
        </mesh>
      ))}
      {/* bed of embers under the logs */}
      {embers.map((e, i) => (
        <mesh key={i} position={[e.x, e.y, e.z]} rotation={[e.a, e.a * 2, 0]} scale={[e.s * 1.3, e.s * 0.7, e.s]}>
          <dodecahedronGeometry args={[1, 0]} />
          <meshBasicMaterial color={e.hot ? '#ff7a24' : '#6e1c08'} toneMapped={false} />
        </mesh>
      ))}
      <pointLight ref={light} position={[0, 0.5, 0.45]} color="#ff8a3a" distance={6.5} decay={1.6} />
    </group>
  );
}

/** Box whose brick courses keep one real-world size on every face. */
function BrickBox({ size, position, mat }: { size: [number, number, number]; position: [number, number, number]; mat: THREE.Material }) {
  const geo = useMemo(() => {
    const g = new THREE.BoxGeometry(...size);
    const p = g.attributes.position,
      n = g.attributes.normal,
      uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const wx = p.getX(i) + position[0],
        wy = p.getY(i) + position[1],
        wz = p.getZ(i);
      if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, wz / BRICK_TILE, wy / BRICK_TILE);
      else if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, wx / BRICK_TILE, wz / BRICK_TILE);
      else uv.setXY(i, wx / BRICK_TILE, wy / BRICK_TILE);
    }
    return g;
  }, [...size, ...position]);
  return <mesh geometry={geo} material={mat} position={position} castShadow receiveShadow />;
}
const BRICK_TILE = 1.15; // metres covered by one brick texture tile

function Candle({ x, y, z, h, seed }: { x: number; y: number; z: number; h: number; seed: number }) {
  const flame = useRef<THREE.Mesh>(null);
  useFrame((s) => {
    const t = sceneTime(s.clock.elapsedTime) + seed * 7;
    flame.current?.scale.set(1, 1 + Math.sin(t * 7.3) * 0.08 + Math.sin(t * 11.9) * 0.06, 1);
  });
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, h / 2, 0]} castShadow>
        <cylinderGeometry args={[0.035, 0.038, h, 18]} />
        <meshStandardMaterial color="#f1e4c8" roughness={0.6} emissive="#ffb766" emissiveIntensity={0.12} />
      </mesh>
      <mesh ref={flame} position={[0, h + 0.045, 0]}>
        <sphereGeometry args={[0.016, 10, 12]} />
        <meshBasicMaterial color="#ffcf7a" toneMapped={false} />
      </mesh>
    </group>
  );
}

function Fireplace({ room, lowMantel }: { room: Doc3D['room']; lowMantel: boolean }) {
  const { x, w, depth } = ROOM.fireplace;
  const { mantelY, openW, openH } = lowMantel ? ROOM.referenceFireplace : { mantelY: ROOM.fireplace.mantelY, openW: 1.12, openH: 0.84 };
  const z0 = ROOM.backZ;
  const brick = brickTexture(lowMantel ? 'brown' : 'red');
  const brickMat = useMemo(() => {
    const t = brick.clone();
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
  }, [brick]);
  // reference: free-standing surround with wallpaper above; enhanced: full chimney breast
  const topY = lowMantel ? mantelY : ROOM.height;
  const front = z0 + depth;
  return (
    <group position={[x, 0, 0]}>
      {/* chimney breast: built around the opening */}
      <BrickBox key={topY} size={[w, topY - openH, depth]} position={[0, (topY + openH) / 2, z0 + depth / 2]} mat={brickMat} />
      {[-1, 1].map((s) => (
        <BrickBox key={s} size={[(w - openW) / 2, openH, depth]} position={[s * (openW / 2 + (w - openW) / 4), openH / 2, z0 + depth / 2]} mat={brickMat} />
      ))}
      {/* firebox interior */}
      <mesh position={[0, openH / 2, z0 + 0.06]}>
        <boxGeometry args={[openW, openH, 0.05]} />
        <meshStandardMaterial color="#120a07" roughness={1} />
      </mesh>
      {/* logs */}
      {[-0.18, 0.18].map((dx, i) => (
        <mesh key={i} position={[dx, 0.08, z0 + depth * 0.55]} rotation={[0, 0.3 - i * 0.6, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.06, 0.07, 0.6, 10]} />
          <meshStandardMaterial color="#3a2414" roughness={1} />
        </mesh>
      ))}
      <group position={[0, 0, z0 + depth * 0.55]} scale={lowMantel ? [1.12, 1.4, 1] : 1}>{room.fireplace && <Fire intensity={room.fireIntensity} />}</group>
      {/* hearth */}
      <mesh position={[0, 0.03, front + 0.22]} receiveShadow castShadow>
        <boxGeometry args={[w + 0.3, 0.06, 0.5]} />
        <meshStandardMaterial color="#6d5f55" roughness={0.7} />
      </mesh>
      {/* mantel */}
      <mesh position={[0, mantelY, front + 0.08]} castShadow receiveShadow>
        <boxGeometry args={[w + 0.32, 0.1, 0.34]} />
        <meshStandardMaterial color="#4b2a18" roughness={0.45} />
      </mesh>
      <mesh position={[0, mantelY - 0.1, front + 0.02]} castShadow>
        <boxGeometry args={[w + 0.12, 0.1, 0.14]} />
        <meshStandardMaterial color="#5a341f" roughness={0.5} />
      </mesh>
      {room.garland && <Garland width={w + 0.3} y={mantelY + 0.06} z={front + 0.2} />}
      {room.stockings && (
        <>
          <Stocking x={-0.8} y={mantelY - 0.08} z={front + 0.24} color="#b01226" size={lowMantel ? 1.05 : 0.88} />
          <Stocking x={-0.02} y={mantelY - 0.08} z={front + 0.24} color="#1e6b47" size={lowMantel ? 1.05 : 0.88} />
          <Stocking x={0.74} y={mantelY - 0.08} z={front + 0.24} color="#b01226" size={lowMantel ? 1.05 : 0.88} />
        </>
      )}
      {room.wreath && <Wreath position={[0, 2.25, (lowMantel ? z0 : front) + 0.04]} />}
      {lowMantel && (
        <>
          <Candle x={-0.62} y={mantelY + 0.05} z={z0 + 0.22} h={0.3} seed={1} />
          <Candle x={-0.46} y={mantelY + 0.05} z={z0 + 0.26} h={0.2} seed={2} />
          <Candle x={0.6} y={mantelY + 0.05} z={z0 + 0.22} h={0.26} seed={3} />
        </>
      )}
    </group>
  );
}

function Garland({ width, y, z }: { width: number; y: number; z: number }) {
  const needle = needleCardTexture(1);
  const { cards, berries } = useMemo(() => {
    const r = rng(9);
    const cards: THREE.Matrix4[] = [];
    const berries: THREE.Vector3[] = [];
    const n = 70;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const px = -width / 2 + t * width;
      const sag = -(Math.sin(t * Math.PI * 3) ** 2) * 0.1;
      for (let k = 0; k < 3; k++) {
        const pos = new THREE.Vector3(px + (r() - 0.5) * 0.08, y + sag + (r() - 0.5) * 0.08, z + (r() - 0.5) * 0.12);
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.9 + r() * 0.6, r() * Math.PI * 2, (r() - 0.5) * 1.4));
        cards.push(new THREE.Matrix4().compose(pos, q, new THREE.Vector3(0.24, 0.34, 1)));
      }
      if (i % 6 === 3) berries.push(new THREE.Vector3(px, y + sag + 0.02, z + 0.1));
    }
    return { cards, berries };
  }, [width, y, z]);
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    cards.forEach((m, i) => ref.current!.setMatrixAt(i, m));
    ref.current.instanceMatrix.needsUpdate = true;
  }, [cards]);
  return (
    <group>
      <instancedMesh ref={ref} args={[undefined, undefined, cards.length]} castShadow frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshStandardMaterial map={needle} alphaTest={0.4} side={THREE.DoubleSide} color="#5e8a3a" roughness={0.8} />
      </instancedMesh>
      {berries.map((b, i) => (
        <group key={i} position={b}>
          {[0, 1, 2].map((k) => (
            <mesh key={k} position={[(k - 1) * 0.035, (k % 2) * 0.03, 0]}>
              <sphereGeometry args={[0.028, 12, 8]} />
              <meshStandardMaterial color="#c8102e" roughness={0.25} metalness={0.1} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function Stocking({ x, y, z, color, size }: { x: number; y: number; z: number; color: string; size: number }) {
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-0.11, 0);
    s.lineTo(0.11, 0);
    s.lineTo(0.11, -0.36);
    s.bezierCurveTo(0.12, -0.44, 0.24, -0.46, 0.26, -0.52);
    s.bezierCurveTo(0.28, -0.6, 0.2, -0.64, 0.1, -0.62);
    s.lineTo(-0.06, -0.58);
    s.bezierCurveTo(-0.14, -0.56, -0.13, -0.5, -0.11, -0.44);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 3, curveSegments: 16 });
  }, []);
  return (
    <group position={[x, y, z]} scale={size}>
      <mesh geometry={geo} castShadow>
        <meshPhysicalMaterial color={color} roughness={0.85} sheen={1} sheenColor={new THREE.Color(color).multiplyScalar(1.6)} />
      </mesh>
      <RoundedBox args={[0.28, 0.1, 0.12]} radius={0.04} position={[0, -0.02, 0.03]} castShadow>
        <meshStandardMaterial color="#f6f1e6" roughness={1} />
      </RoundedBox>
    </group>
  );
}

function Wreath({ position }: { position: [number, number, number] }) {
  const needle = needleCardTexture(0);
  const mats = useMemo(() => {
    const r = rng(3);
    const out: THREE.Matrix4[] = [];
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2;
      const rr = 0.3 + (r() - 0.5) * 0.08;
      const pos = new THREE.Vector3(Math.cos(a) * rr, Math.sin(a) * rr, (r() - 0.5) * 0.06);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.8, (r() - 0.5) * 0.8, a + Math.PI / 2 + (r() - 0.5)));
      out.push(new THREE.Matrix4().compose(pos, q, new THREE.Vector3(0.2, 0.28, 1)));
    }
    return out;
  }, []);
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    mats.forEach((m, i) => ref.current!.setMatrixAt(i, m));
    ref.current.instanceMatrix.needsUpdate = true;
  }, [mats]);
  return (
    <group position={position}>
      <instancedMesh ref={ref} args={[undefined, undefined, mats.length]} castShadow frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshStandardMaterial map={needle} alphaTest={0.4} side={THREE.DoubleSide} color="#4f7d33" />
      </instancedMesh>
      <group position={[0, -0.3, 0.06]}>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.08, 0, 0]} rotation={[0, 0, s * 0.6]} scale={[1.3, 0.8, 0.6]}>
            <torusGeometry args={[0.06, 0.025, 8, 16]} />
            <meshStandardMaterial color="#c8102e" roughness={0.4} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

// ------------------------------------------------------------------ gifts
export function GiftBox({ g, onClick }: { g: Gift3D; onClick?: () => void }) {
  const paper = giftPaperTexture(g.paper, g.pattern);
  const ribbonMat = useMemo(() => new THREE.MeshStandardMaterial({ color: g.ribbon, roughness: 0.35, metalness: 0.25 }), [g.ribbon]);
  return (
    <group name={`gift:${g.id}`} position={[g.x, 0, g.z]} rotation={[0, g.rotation, 0]} onClick={onClick}>
      <mesh position={[0, g.h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[g.w, g.h, g.d]} />
        <meshStandardMaterial map={paper} roughness={0.6} />
      </mesh>
      <mesh position={[0, g.h + 0.012, 0]} castShadow>
        <boxGeometry args={[g.w + 0.02, 0.04, g.d + 0.02]} />
        <meshStandardMaterial map={paper} roughness={0.6} />
      </mesh>
      <mesh position={[0, g.h / 2 + 0.01, 0]} material={ribbonMat}>
        <boxGeometry args={[0.05, g.h + 0.05, g.d + 0.025]} />
      </mesh>
      <mesh position={[0, g.h / 2 + 0.01, 0]} material={ribbonMat}>
        <boxGeometry args={[g.w + 0.025, g.h + 0.05, 0.05]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.06, g.h + 0.07, 0]} rotation={[Math.PI / 2, s * 0.5, 0]} scale={[1, 1, 1.4]} material={ribbonMat} castShadow>
          <torusGeometry args={[0.055, 0.018, 8, 20]} />
        </mesh>
      ))}
    </group>
  );
}

export function Room({ room, shadows, lowMantel = false }: { room: Doc3D['room']; shadows: boolean; lowMantel?: boolean }) {
  return (
    <group>
      <Walls room={room} />
      <Floor room={room} />
      <Window room={room} />
      <Curtains color={room.curtainColor} />
      <Sofa color={room.sofaColor} />
      <Fireplace room={room} lowMantel={lowMantel} />
      {shadows && null}
    </group>
  );
}
