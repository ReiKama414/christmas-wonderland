import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import { heartPath, starPath, type Doc3D, type Ornament3D, type OrnamentDesign } from '@cw/shared';
import { hangTransform, renderFace } from '../lib/compose';
import { floorTexture, needleCardTexture } from './textures';
import { stepSwing } from './swing';
import { ornamentPosition } from './treeMath';
import { sceneTime } from '../store/editor3d';

// ------------------------------------------------------------------ face textures
const faceCache = new Map<string, Promise<THREE.Texture>>();
function faceKey(d: OrnamentDesign) {
  return JSON.stringify([d.image?.length, d.image?.slice(0, 64), d.image?.slice(-64), d.assetId, d.text, d.font, d.mask, d.strokeWidth, d.strokeColor, d.filters, d.opacity, d.glow, d.glowColor, d.baseColor, d.accentColor, d.type]);
}
export function useFaceTexture(design: OrnamentDesign | undefined) {
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  const key = design ? faceKey(design) : '';
  useEffect(() => {
    if (!design) return;
    let alive = true;
    let p = faceCache.get(key);
    if (!p) {
      p = renderFace({ ...design, shadow: 0 }, 512).then((c) => {
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        return t;
      });
      faceCache.set(key, p);
    }
    p.then((t) => alive && setTex(t)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [key]);
  return tex;
}

function materialFor(design: OrnamentDesign, color = design.baseColor): THREE.Material {
  const c = new THREE.Color(color);
  switch (design.material) {
    case 'metal':
      // partly diffuse metal: with the scene's soft environment a pure metal goes black wherever no highlight lands
      return new THREE.MeshStandardMaterial({ color: c, metalness: 0.6, roughness: 0.28 });
    case 'glass':
      return new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.15, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04, reflectivity: 0.9, envMapIntensity: 1.6 });
    case 'acrylic':
      // plain blending, not transmission: the transmission pass leaves out transparent objects, so the photo
      // inside vanished (and it renders the whole scene a second time)
      return new THREE.MeshPhysicalMaterial({ color: c, transparent: true, opacity: 0.42, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.6, depthWrite: false });
    case 'wood':
      return new THREE.MeshStandardMaterial({ map: floorTexture('oak'), color: new THREE.Color('#f0dcc2').lerp(c, 0.12), roughness: 0.75 });
    case 'felt':
      return new THREE.MeshPhysicalMaterial({ color: c, roughness: 1, sheen: 1, sheenColor: c.clone().multiplyScalar(1.5) });
    case 'matte':
    case 'paper':
      return new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 });
    default:
      return new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.35, roughness: 0.18, clearcoat: 0.8, envMapIntensity: 1.3 });
  }
}

const shapeGeoCache = new Map<string, THREE.ExtrudeGeometry>();
function extrudedSvgPath(key: string, d: string, scale: number, depth: number) {
  const k = key + depth.toFixed(3);
  let g = shapeGeoCache.get(k);
  if (!g) {
    const shape = new THREE.Shape();
    // parse the simple M/L/C/Z paths our generators produce
    const tokens = d.match(/[MLCZ]|-?\d*\.?\d+/g) ?? [];
    let i = 0;
    let cmd = '';
    const num = () => Number(tokens[i++]);
    while (i < tokens.length) {
      const t = tokens[i];
      if (/[MLCZ]/.test(t)) {
        cmd = t;
        i++;
        if (cmd === 'Z') shape.closePath();
        continue;
      }
      if (cmd === 'M') shape.moveTo(num() * scale, -num() * scale);
      else if (cmd === 'L') shape.lineTo(num() * scale, -num() * scale);
      else if (cmd === 'C') shape.bezierCurveTo(num() * scale, -num() * scale, num() * scale, -num() * scale, num() * scale, -num() * scale);
      else i++;
    }
    g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: depth * 0.25, bevelSize: depth * 0.2, bevelSegments: 3, curveSegments: 12 });
    g.center();
    shapeGeoCache.set(k, g);
  }
  return g;
}

function FacePlane({ tex, size, z = 0, circle = false }: { tex: THREE.Texture | null; size: number; z?: number; circle?: boolean }) {
  if (!tex) return null;
  return (
    <mesh position={[0, 0, z]}>
      {circle ? <circleGeometry args={[size / 2, 40]} /> : <planeGeometry args={[size, size]} />}
      <meshStandardMaterial map={tex} transparent alphaTest={0.08} roughness={0.55} side={THREE.FrontSide} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={0.1} />
    </mesh>
  );
}

function Medallion({ tex, r, z, ring }: { tex: THREE.Texture | null; r: number; z: number; ring: string }) {
  return (
    <group position={[0, 0, z]}>
      <mesh>
        <circleGeometry args={[r, 40]} />
        <meshStandardMaterial color="#fff8ea" roughness={0.6} />
      </mesh>
      {tex && (
        <mesh position={[0, 0, 0.001]}>
          <circleGeometry args={[r, 40]} />
          <meshStandardMaterial map={tex} transparent roughness={0.5} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={0.1} />
        </mesh>
      )}
      <mesh position={[0, 0, 0.003]}>
        <torusGeometry args={[r, r * 0.1, 10, 40]} />
        <meshStandardMaterial color={ring} metalness={0.6} roughness={0.3} />
      </mesh>
    </group>
  );
}

/** Flat cut-out with real thickness: stacked silhouette layers form the edge. */
function Cutout({ tex, size, thickness, edge }: { tex: THREE.Texture | null; size: number; thickness: number; edge: string }) {
  const layers = Math.max(1, Math.round(thickness * 10));
  const depth = 0.004 + thickness * 0.03;
  const edgeMat = useMemo(() => {
    if (!tex) return null;
    // solid-colour silhouette of the face for the extruded edge
    const src = tex.image as HTMLCanvasElement;
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const g = c.getContext('2d')!;
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = edge;
    g.fillRect(0, 0, c.width, c.height);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: t, color: '#c9c7c4', alphaTest: 0.25, alphaToCoverage: true, roughness: 0.85, side: THREE.DoubleSide, emissive: new THREE.Color(edge), emissiveIntensity: 0.05 });
  }, [tex, edge]);
  if (!tex || !edgeMat) return null;
  return (
    <group>
      <mesh position={[0, 0, depth / 2]}>
        <planeGeometry args={[size, size]} />
        {/* photos stay readable inside the tree's shadow, as in the reference */}
        {/* the room lights add up to more than 1, so a full-white tint burned pale fur and sticker borders out */}
        <meshStandardMaterial map={tex} color="#c9c7c4" alphaTest={0.25} alphaToCoverage roughness={0.75} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={0.05} />
      </mesh>
      {Array.from({ length: layers }, (_, i) => (
        <mesh key={i} position={[0, 0, depth / 2 - ((i + 1) / (layers + 1)) * depth]} material={edgeMat}>
          <planeGeometry args={[size, size]} />
        </mesh>
      ))}
      {/* plain card-stock back, like a printed standee: a dark photo read as a black hole in the tree. Same way round
          as the front — turned about, an asymmetric photo showed its own mirrored outline behind it */}
      <mesh position={[0, 0, -depth / 2]} material={edgeMat}>
        <planeGeometry args={[size, size]} />
      </mesh>
    </group>
  );
}

function Cap({ y, color = '#c9a04a' }: { y: number; color?: string }) {
  return (
    <group position={[0, y, 0]}>
      <mesh>
        <cylinderGeometry args={[0.022, 0.026, 0.03, 14]} />
        <meshStandardMaterial color={color} metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.028, 0]}>
        <torusGeometry args={[0.012, 0.003, 6, 14]} />
        <meshStandardMaterial color={color} metalness={0.6} roughness={0.3} />
      </mesh>
    </group>
  );
}

/** The model of one ornament, hanging from the origin (string at y=0, body below). */
/**
 * The ornament hung by its chosen point: that point sits on the hook (the origin) and the body swings round
 * until its centre is below it. `upright` ignores the hook, for use as a tree topper.
 */
export function OrnamentModel({ design, upright = false }: { design: OrnamentDesign; upright?: boolean }) {
  const hang = upright ? null : hangTransform(design.hangPoint);
  // keyed by type: a reused mesh would restore the previous type's material when its children unmount
  if (!hang) return <OrnamentShape key={design.type} design={design} />;
  const S = 0.26;
  const cord = Math.hypot(hang.x - 0.5, 0.5 - hang.y) * S;
  return (
    <group>
      <group rotation={[0, 0, hang.tilt]}>
        <group position={[-(hang.x - 0.5) * S, hang.y * S, 0]}>
          <OrnamentShape key={design.type} design={design} />
        </group>
      </group>
      {/* cord down to the body, just behind it: the corner of a cut-out is often empty */}
      <mesh position={[0, -cord / 2, -0.006]}>
        <cylinderGeometry args={[0.0022, 0.0022, cord, 6]} />
        <meshStandardMaterial color="#e9e2d0" roughness={0.7} />
      </mesh>
    </group>
  );
}

function OrnamentShape({ design }: { design: OrnamentDesign }) {
  const tex = useFaceTexture(design);
  const mat = useMemo(() => materialFor(design), [design.material, design.baseColor]);
  const S = 0.26; // nominal height in metres
  switch (design.type) {
    case 'glassBall': {
      const r = S * 0.48;
      return (
        <group position={[0, -r - 0.03, 0]}>
          <mesh material={mat}>
            <sphereGeometry args={[r, 40, 28]} />
          </mesh>
          {/* in front of the sphere: at 0.86r the photo sat inside the ball and only the ring showed */}
          <Medallion tex={tex} r={r * 0.5} z={r * 1.005} ring={design.accentColor} />
          <Cap y={r + 0.005} />
        </group>
      );
    }
    case 'bell': {
      const pts = [
        [0.0, 0.0],
        [0.11, 0.0],
        [0.115, 0.02],
        [0.085, 0.06],
        [0.075, 0.13],
        [0.055, 0.19],
        [0.0, 0.205],
      ].map(([x, y]) => new THREE.Vector2(x, y));
      return (
        <group position={[0, -0.24, 0]}>
          <mesh material={materialFor({ ...design, material: design.material === 'glossy' ? 'metal' : design.material })}>
            <latheGeometry args={[pts, 32]} />
          </mesh>
          <mesh position={[0, -0.012, 0]}>
            <sphereGeometry args={[0.025, 16, 12]} />
            <meshStandardMaterial color="#8a6a2a" metalness={0.6} roughness={0.35} />
          </mesh>
          <group position={[0, 0.095, 0.097]} rotation={[-0.2, 0, 0]}>
            <Medallion tex={tex} r={0.045} z={0} ring={design.accentColor} />
          </group>
          <Cap y={0.215} />
        </group>
      );
    }
    case 'star': {
      const g = extrudedSvgPath('star', starPath(0, 0, 50, 23), S / 100, 0.03 + design.thickness * 0.04);
      return (
        <group position={[0, -S * 0.52, 0]}>
          <mesh geometry={g} material={mat} />
          <Medallion tex={tex} r={S * 0.17} z={0.04 + design.thickness * 0.03} ring={design.accentColor} />
        </group>
      );
    }
    case 'heart': {
      const g = extrudedSvgPath('heart', heartPath(0, 0, 40), S / 85, 0.03 + design.thickness * 0.04);
      return (
        <group position={[0, -S * 0.5, 0]}>
          <mesh geometry={g} material={mat} />
          {tex && (
            <mesh position={[0, 0.01, 0.045 + design.thickness * 0.03]}>
              <circleGeometry args={[S * 0.24, 40]} />
              <meshStandardMaterial map={tex} transparent roughness={0.5} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={0.1} />
            </mesh>
          )}
        </group>
      );
    }
    case 'stocking': {
      const d = 'M-22 -40 L22 -40 L22 2 C34 4 44 10 44 24 C44 38 26 40 14 34 L-14 20 C-26 14 -22 2 -22 0 Z';
      const g = extrudedSvgPath('stocking', d, S / 85, 0.04 + design.thickness * 0.03);
      return (
        <group position={[0, -S * 0.55, 0]}>
          <mesh geometry={g}>
            <meshPhysicalMaterial map={knitTexture(design.baseColor, S / 85)} roughness={0.95} sheen={1} sheenColor={new THREE.Color(design.baseColor).multiplyScalar(1.4)} />
          </mesh>
          <RoundedBox args={[S * 0.64, S * 0.26, 0.08]} radius={0.03} position={[-S * 0.13, S * 0.42, 0]}>
            <meshPhysicalMaterial color="#fbf3df" roughness={1} sheen={1} sheenColor="#ffffff" />
          </RoundedBox>
          <group position={[-S * 0.13, S * 0.06, 0]}>
            <Medallion tex={tex} r={S * 0.19} z={0.05 + design.thickness * 0.02} ring={design.accentColor} />
          </group>
        </group>
      );
    }
    case 'frame':
    case 'woodSign':
    case 'metalTag':
    case 'acrylic': {
      const w = S * 0.82,
        h = S * 0.95;
      const depth = 0.015 + design.thickness * 0.03;
      const frameMat =
        design.type === 'frame'
          ? materialFor({ ...design, material: 'metal' }, design.accentColor)
          : design.type === 'woodSign'
            ? materialFor({ ...design, material: 'wood' })
            : design.type === 'metalTag'
              ? materialFor({ ...design, material: 'metal' }, '#c9ced6')
              : materialFor({ ...design, material: 'acrylic' }, '#e6f2ff');
      return (
        <group position={[0, -h / 2 - 0.03, 0]}>
          <RoundedBox args={[w, h, depth]} radius={design.type === 'metalTag' ? 0.03 : 0.008} material={frameMat} />
          <mesh position={[0, 0, depth / 2 + 0.001]} renderOrder={1}>
            <planeGeometry args={[w * 0.84, h * 0.84]} />
            <meshStandardMaterial map={tex ?? undefined} transparent alphaTest={0.05} roughness={0.5} color={tex ? '#fff' : '#f3ead6'} />
          </mesh>
          <mesh position={[0, h / 2 - 0.012, 0]}>
            <torusGeometry args={[0.012, 0.003, 6, 12]} />
            <meshStandardMaterial color="#c9a04a" metalness={0.6} roughness={0.3} />
          </mesh>
        </group>
      );
    }
    case 'snowflake': {
      const arms = [0, 1, 2, 3, 4, 5];
      return (
        <group position={[0, -S * 0.5, 0]}>
          {arms.map((i) => (
            <group key={i} rotation={[0, 0, (i * Math.PI) / 3]}>
              <mesh position={[0, S * 0.24, 0]} material={mat}>
                <boxGeometry args={[0.016, S * 0.48, 0.012 + design.thickness * 0.01]} />
              </mesh>
              {[-1, 1].map((s) => (
                <mesh key={s} position={[s * 0.02, S * 0.33, 0]} rotation={[0, 0, -s * 0.8]} material={mat}>
                  <boxGeometry args={[0.012, S * 0.13, 0.012]} />
                </mesh>
              ))}
            </group>
          ))}
          <Medallion tex={tex} r={S * 0.14} z={0.012} ring="#cfe3ff" />
        </group>
      );
    }
    case 'bow': {
      return (
        <group position={[0, -S * 0.35, 0]}>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * S * 0.17, 0.02, 0]} rotation={[0, 0, s * 0.35]} scale={[1.5, 0.95, 0.55]} material={mat}>
              <torusGeometry args={[S * 0.1, S * 0.035, 10, 24]} />
            </mesh>
          ))}
          {[-1, 1].map((s) => (
            <mesh key={'t' + s} position={[s * S * 0.07, -S * 0.2, 0]} rotation={[0, 0, s * 0.25]} material={mat}>
              <boxGeometry args={[S * 0.08, S * 0.36, 0.01]} />
            </mesh>
          ))}
          <Medallion tex={tex} r={S * 0.08} z={0.03} ring={design.accentColor} />
        </group>
      );
    }
    case 'candy': {
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0.05, -0.3, 0), new THREE.Vector3(0.05, -0.05, 0), new THREE.Vector3(0.03, 0.03, 0), new THREE.Vector3(-0.03, 0.04, 0), new THREE.Vector3(-0.06, -0.02, 0)]);
      return (
        <group position={[0, -0.04, 0]}>
          <mesh>
            <tubeGeometry args={[curve, 48, 0.022, 12, false]} />
            <meshPhysicalMaterial map={candyStripe(design.baseColor)} roughness={0.25} clearcoat={1} />
          </mesh>
          <group position={[0.05, -0.2, 0.025]}>
            <Medallion tex={tex} r={0.04} z={0} ring={design.accentColor} />
          </group>
        </group>
      );
    }
    case 'plush': {
      return (
        <group position={[0, -S * 0.5, 0]}>
          <mesh scale={[1, 0.95, 0.75]}>
            <sphereGeometry args={[S * 0.42, 32, 24]} />
            <meshPhysicalMaterial color={design.baseColor} roughness={1} sheen={1} sheenColor={new THREE.Color(design.baseColor).multiplyScalar(1.6)} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * S * 0.27, S * 0.32, 0]}>
              <sphereGeometry args={[S * 0.11, 16, 12]} />
              <meshPhysicalMaterial color={design.baseColor} roughness={1} sheen={1} />
            </mesh>
          ))}
          <FacePlane tex={tex} size={S * 0.6} z={S * 0.32} circle />
        </group>
      );
    }
    case 'envelope': {
      const w = S * 1.05,
        h = S * 0.7;
      return (
        <group position={[0, -h / 2 - 0.03, 0]}>
          <mesh>
            <boxGeometry args={[w, h, 0.012]} />
            <meshStandardMaterial color="#fbf4e4" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0, 0.0065]}>
            <shapeGeometry args={[envelopeFlap(w, h)]} />
            <meshStandardMaterial color="#e2d0aa" roughness={0.9} />
          </mesh>
          <mesh position={[0, -h * 0.06, 0.011]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.02, 0.022, 0.009, 24]} />
            <meshStandardMaterial color={design.baseColor} roughness={0.4} />
          </mesh>
          <group position={[w * 0.3, h * 0.22, 0.008]}>{tex && <FacePlane tex={tex} size={w * 0.3} />}</group>
        </group>
      );
    }
    case 'giftBox': {
      const b = S * 0.6;
      return (
        <group position={[0, -b / 2 - 0.06, 0]}>
          <mesh>
            <boxGeometry args={[b, b, b]} />
            <meshStandardMaterial color={design.baseColor} roughness={0.55} />
          </mesh>
          <mesh>
            <boxGeometry args={[b * 0.18, b * 1.02, b * 1.02]} />
            <meshStandardMaterial color={design.accentColor} metalness={0.4} roughness={0.35} />
          </mesh>
          <FacePlane tex={tex} size={b * 0.72} z={b / 2 + 0.002} />
          <mesh position={[0, b / 2 + 0.03, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.03, 0.01, 8, 16]} />
            <meshStandardMaterial color={design.accentColor} metalness={0.4} roughness={0.35} />
          </mesh>
        </group>
      );
    }
    case 'petPhoto': {
      return (
        <group position={[0, -S * 0.5, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[S * 0.42, S * 0.42, 0.02 + design.thickness * 0.02, 40]} />
            <meshStandardMaterial color={design.accentColor} metalness={0.5} roughness={0.35} />
          </mesh>
          {/* paw beads round the rim, as in the 2D drawing */}
          {[-0.95, -0.35, 0.35, 0.95].map((a) => (
            <mesh key={a} position={[Math.sin(a) * S * 0.45, Math.cos(a) * S * 0.45, 0]}>
              <sphereGeometry args={[S * 0.055, 16, 12]} />
              <meshStandardMaterial color={design.accentColor} metalness={0.5} roughness={0.35} />
            </mesh>
          ))}
          <Medallion tex={tex} r={S * 0.36} z={0.012 + design.thickness * 0.01} ring={design.accentColor} />
        </group>
      );
    }
    default: {
      // photoTag, memeStandee, text: cut-out with thickness
      return (
        <group position={[0, -S * (design.type === 'memeStandee' ? 0.62 : 0.5), 0]}>
          <Cutout tex={tex} size={S * (design.type === 'memeStandee' ? 1.3 : 1.05)} thickness={design.thickness} edge={design.type !== 'memeStandee' ? design.strokeColor : design.strokeWidth > 0 ? '#ffffff' : '#b8ab98'} />
        </group>
      );
    }
  }
}

const flapCache = new Map<string, THREE.Shape>();
function envelopeFlap(w: number, h: number) {
  const k = `${w}:${h}`;
  let s = flapCache.get(k);
  if (!s) {
    s = new THREE.Shape([new THREE.Vector2(-w / 2, h / 2), new THREE.Vector2(0, -h * 0.08), new THREE.Vector2(w / 2, h / 2)]);
    flapCache.set(k, s);
  }
  return s;
}

// Knitted stocking, as in the video: rows of soft zigzag stitches, a pale band with a row of square motifs above
// the foot. Mapped onto the extruded stocking path (x -22..44, y -40..40 in path units).
const knitCache = new Map<string, THREE.Texture>();
function knitTexture(color: string, sc: number) {
  const key = color + sc.toFixed(4);
  let t = knitCache.get(key);
  if (!t) {
    const c = document.createElement('canvas');
    c.width = 264;
    c.height = 320;
    const g = c.getContext('2d')!;
    const base = new THREE.Color(color);
    const light = base.clone().lerp(new THREE.Color('#ffffff'), 0.38).getStyle();
    const dark = base.clone().multiplyScalar(0.86).getStyle();
    g.fillStyle = color;
    g.fillRect(0, 0, 264, 320);
    // fine knit: alternating V columns
    g.globalAlpha = 0.18;
    g.strokeStyle = dark;
    g.lineWidth = 1.5;
    for (let y = 0; y < 320; y += 8)
      for (let x = 0; x < 264; x += 10) {
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 5, y + 6);
        g.lineTo(x + 10, y);
        g.stroke();
      }
    g.globalAlpha = 1;
    // zigzag rows
    g.strokeStyle = light;
    g.lineWidth = 3;
    g.lineJoin = 'round';
    for (const y of [70, 110, 150, 250, 290]) {
      g.beginPath();
      for (let x = -12, k = 0; x <= 276; x += 12, k++) g.lineTo(x, y + (k % 2 ? 5 : -5));
      g.stroke();
    }
    // pale band with square motifs
    g.fillStyle = light;
    g.fillRect(0, 186, 264, 16);
    g.fillStyle = '#fbf7ee';
    for (let x = 14; x < 264; x += 34) g.fillRect(x, 212, 11, 11);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    // ExtrudeGeometry front-face UVs are the shape's own coordinates
    t.repeat.set(1 / (66 * sc), 1 / (80 * sc));
    t.offset.set(22 / 66, 0.5);
    knitCache.set(key, t);
  }
  return t;
}

const stripeCache = new Map<string, THREE.Texture>();
function candyStripe(color: string) {
  let t = stripeCache.get(color);
  if (!t) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 32;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 256, 32);
    g.fillStyle = color;
    for (let x = -32; x < 256; x += 32) {
      g.beginPath();
      g.moveTo(x, 32);
      g.lineTo(x + 14, 32);
      g.lineTo(x + 30, 0);
      g.lineTo(x + 16, 0);
      g.fill();
    }
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(6, 1);
    stripeCache.set(color, t);
  }
  return t;
}

// ------------------------------------------------------------------ hanging + swing physics
export interface HangingProps {
  orn: Ornament3D;
  design: OrnamentDesign;
  tree: Doc3D['tree'];
  selected?: boolean;
  ghost?: boolean;
  onPointerDown?: (e: ThreeEvent<PointerEvent>) => void;
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
  badge?: 'locked' | 'open' | null;
}

/**
 * Each ornament is a damped pendulum about its hook: a light breeze, a kick when it is placed or touched,
 * and a soft collision push away from the foliage keep it lively without passing through the tree.
 */
export function HangingOrnament({ orn, design, tree, selected, ghost, onPointerDown, onClick, badge }: HangingProps) {
  const pivot = useRef<THREE.Group>(null);
  const state = useRef({ ax: 0.25, az: 0.35, vx: 0, vz: 0, seed: Math.random() * 100 });
  const pos = useMemo(() => ornamentPosition(tree, orn.u, orn.theta, orn.depth), [tree.height, tree.radius, orn.u, orn.theta, orn.depth]);
  useEffect(() => {
    state.current.vz += 1.2;
    state.current.vx += 0.6;
  }, [orn.u, orn.theta]);
  useFrame((s, dtRaw) => {
    const g = pivot.current;
    if (!g) return;
    const dt = Math.min(dtRaw, 1 / 30);
    const st = state.current;
    const t = sceneTime(s.clock.elapsedTime) + st.seed;
    const wind = Math.sin(t * 0.9) * 0.18 + Math.sin(t * 2.3) * 0.08;
    stepSwing(st, dt, wind, orn.scale, orn.tilt);
    g.rotation.set(st.ax, 0, st.az);
  });
  const scale = orn.scale * (tree.height / 3.1);
  return (
    <group position={pos} rotation={[0, orn.theta, 0]}>
      {/* hook string */}
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.0018, 0.0018, 0.06, 4]} />
        <meshBasicMaterial color="#f2efe6" />
      </mesh>
      {/* the branch tip it hangs from, reaching back into the tree */}
      {[-0.7, 0.7].map((roll) => (
        <mesh key={roll} position={[0, 0.052, -0.1 * (tree.height / 3.1)]} rotation={[Math.PI / 2 - 0.16, roll, 0]} scale={[0.17 * (tree.height / 3.1), 0.36 * (tree.height / 3.1), 1]} receiveShadow>
          <planeGeometry args={[1, 1]} />
          <meshStandardMaterial map={needleCardTexture(1)} color={tree.needleColor} alphaTest={0.36} alphaToCoverage side={THREE.DoubleSide} roughness={0.8} emissive={tree.needleColor} emissiveIntensity={0.1} />
        </mesh>
      ))}
      <group ref={pivot} name={`swing:${orn.id}`} onPointerDown={onPointerDown} onClick={onClick}>
        <group scale={scale} rotation={[0, orn.spin, 0]}>
          <OrnamentModel design={design} />
        </group>
        {selected && (
          <mesh position={[0, -0.14 * scale, -0.03]}>
            <ringGeometry args={[0.17 * scale, 0.19 * scale, 48]} />
            <meshBasicMaterial color="#f1d58a" toneMapped={false} transparent opacity={0.9} />
          </mesh>
        )}
        {ghost && (
          <mesh position={[0, -0.14 * scale, -0.02]}>
            <circleGeometry args={[0.2 * scale, 32]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.18} depthWrite={false} />
          </mesh>
        )}
        {badge && (
          <mesh position={[0.1 * scale, -0.02, 0.06]}>
            <circleGeometry args={[0.035, 20]} />
            <meshBasicMaterial color={badge === 'locked' ? '#b3202a' : '#d9a441'} toneMapped={false} />
          </mesh>
        )}
      </group>
    </group>
  );
}
