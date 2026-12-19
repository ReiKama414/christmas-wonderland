import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Bloom, DepthOfField, EffectComposer, Noise, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { ColorTune, FILM_DEFAULT, FilmGrade, SoftDiffusion } from './FilmLook';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Doc3D, Ornament3D, OrnamentDesign, PublicMessage, Quality } from '@cw/shared';
import { QUALITY } from '../lib/device';
import { sceneClock, sceneTime, treeTurn, type CameraMode } from '../store/editor3d';
import { GiftBox, Room } from './Room';
import { StarTopper, TreeGlow, TreeLights } from './Lights';
import { HangingOrnament, OrnamentModel } from './Ornaments';
import { Tree, TreeSkirt } from './Tree';
import { FOLIAGE_BOTTOM, LIGHT_LEVELS, pointToTree, radiusAt, yAt } from './treeMath';

export const TARGET = new THREE.Vector3(0, 1.5, 0);
/** Above the reference tray the view is shorter, so it frames the tree closer: topper under the toolbar, gifts just above the tray. */
const CLOSE = { target: new THREE.Vector3(0, 1.62, 0), fov: 35 };

export interface CameraPose {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
}

/** Reference framing: tree ~75% of frame height, room visible on both sides. Wider FOV on portrait screens. */
export function referencePose(aspect: number): CameraPose {
  const baseFov = 40;
  // keep at least ~4.6m of horizontal coverage at the tree on narrow (portrait) screens
  const needH = 4.6;
  const dist = 6.4;
  const hfov = 2 * Math.atan(needH / 2 / dist);
  const vfovForWidth = (2 * Math.atan(Math.tan(hfov / 2) / aspect) * 180) / Math.PI;
  const fov = Math.max(baseFov, Math.min(70, aspect < 1 ? vfovForWidth : baseFov));
  return { pos: new THREE.Vector3(0, 1.72, dist), target: TARGET.clone(), fov };
}

export type VideoPath = 'reference' | 'dolly' | 'arc' | 'crane' | 'gifts' | 'orbit';

export function videoPose(path: VideoPath, t: number, aspect: number): CameraPose {
  const base = referencePose(aspect);
  const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // easeInOutQuad
  const pos = base.pos.clone();
  const target = base.target.clone();
  let fov = base.fov;
  switch (path) {
    case 'reference': // gentle push-in with a small sideways drift, like the reference clip
      pos.z = THREE.MathUtils.lerp(6.6, 4.6, e);
      pos.x = Math.sin(e * Math.PI) * 0.6;
      pos.y = THREE.MathUtils.lerp(1.75, 1.6, e);
      break;
    case 'dolly':
      pos.z = THREE.MathUtils.lerp(7.2, 3.6, e);
      target.y = THREE.MathUtils.lerp(1.5, 1.7, e);
      break;
    case 'arc': {
      const a = THREE.MathUtils.lerp(-0.75, 0.75, e);
      pos.set(Math.sin(a) * 5.6, 1.7, Math.cos(a) * 5.6);
      break;
    }
    case 'orbit': {
      const a = Math.sin(t * Math.PI * 2) * 0.95;
      pos.set(Math.sin(a) * 4.8, 1.55 + Math.sin(t * Math.PI * 4) * 0.15, Math.cos(a) * 4.8);
      break;
    }
    case 'crane':
      pos.set(0.6, THREE.MathUtils.lerp(0.6, 3.1, e), THREE.MathUtils.lerp(4.4, 5.8, e));
      target.y = THREE.MathUtils.lerp(0.7, 1.9, e);
      break;
    case 'gifts':
      pos.set(THREE.MathUtils.lerp(-1.2, 0.4, e), THREE.MathUtils.lerp(0.55, 1.9, e), THREE.MathUtils.lerp(2.6, 5.4, e));
      target.set(0, THREE.MathUtils.lerp(0.25, 1.6, e), 0);
      fov = THREE.MathUtils.lerp(48, base.fov, e);
      break;
  }
  return { pos, target, fov };
}

// ------------------------------------------------------------------ imperative scene API (used by HTML UI)
export interface CaptureOptions {
  width: number;
  height: number;
  transparent?: boolean;
  path?: VideoPath;
  t?: number; // 0..1 along path
  time?: number; // seconds of scene time
}

export const sceneApi: {
  raycastTree: (clientX: number, clientY: number) => { u: number; theta: number } | null;
  nearestLevel: (clientX: number, clientY: number) => number | null;
  capture: (o: CaptureOptions) => Promise<HTMLCanvasElement>;
  beginManual: (o: { width: number; height: number; transparent?: boolean }) => Promise<void>;
  renderFrame: (o: { path: VideoPath; t: number; time: number }) => HTMLCanvasElement;
  endManual: () => void;
  canvas: () => HTMLCanvasElement | null;
  /** Current swing of an ornament in radians: tilt away from the tree, sideways. */
  swing: (ornamentId: string) => { ax: number; az: number } | null;
  /** Where a named object's centre is on screen (client px), for tests and tooltips. */
  screenOf: (name: string) => { x: number; y: number } | null;
  ready: boolean;
} = {
  raycastTree: () => null,
  nearestLevel: () => null,
  screenOf: () => null,
  capture: async () => document.createElement('canvas'),
  beginManual: async () => {},
  renderFrame: () => document.createElement('canvas'),
  endManual: () => {},
  canvas: () => null,
  swing: () => null,
  ready: false,
};

// handle for automated tests, like __cwEditor3D
if (typeof window !== 'undefined') (window as unknown as Record<string, unknown>).__cwScene3D = sceneApi;

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const _hitLocal = new THREE.Vector3();
const _camGoal = new THREE.Vector3();

function Bridge({ tree, setTransparent, orbitRef, treeGroupRef }: { tree: Doc3D['tree']; setTransparent: (v: boolean) => void; orbitRef: React.RefObject<any>; treeGroupRef: React.RefObject<THREE.Group | null> }) {
  const get = useThree((s) => s.get);
  const proxy = useMemo(() => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      pts.push(new THREE.Vector2(radiusAt(tree, u) * 0.92, yAt(tree, u)));
    }
    const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    m.updateMatrixWorld();
    return m;
  }, [tree.height, tree.radius]);
  const saved = useRef<{ w: number; h: number; dpr: number; pos: THREE.Vector3; quat: THREE.Quaternion; fov: number } | null>(null);

  useEffect(() => {
    const ndc = (x: number, y: number) => {
      const r = get().gl.domElement.getBoundingClientRect();
      return new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    };
    sceneApi.canvas = () => get().gl.domElement;
    sceneApi.swing = (id) => {
      const g = get().scene.getObjectByName(`swing:${id}`);
      return g ? { ax: g.rotation.x, az: g.rotation.z } : null;
    };
    sceneApi.screenOf = (name) => {
      const { scene, camera, gl } = get();
      const o = scene.getObjectByName(name);
      if (!o) return null;
      const v = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).project(camera);
      const r = gl.domElement.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    };
    sceneApi.raycastTree = (x, y) => {
      const { gl, camera, raycaster } = get();
      const r = gl.domElement.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null;
      raycaster.setFromCamera(ndc(x, y), camera);
      const hit = raycaster.intersectObject(proxy, false)[0];
      if (!hit) return null;
      const yaw = treeGroupRef.current?.rotation.y ?? 0;
      if (yaw) {
        _hitLocal.copy(hit.point).applyAxisAngle(Y_AXIS, -yaw);
        return pointToTree(tree, _hitLocal);
      }
      return pointToTree(tree, hit.point);
    };
    sceneApi.nearestLevel = (x, y) => {
      const hit = sceneApi.raycastTree(x, y);
      if (!hit) return null;
      let best = 0;
      LIGHT_LEVELS.forEach((u, i) => {
        if (Math.abs(u - hit.u) < Math.abs(LIGHT_LEVELS[best] - hit.u)) best = i;
      });
      return best;
    };
    sceneApi.beginManual = async ({ width, height, transparent }) => {
      const s = get();
      const persp = s.camera as THREE.PerspectiveCamera;
      saved.current = { w: s.size.width, h: s.size.height, dpr: s.viewport.dpr, pos: persp.position.clone(), quat: persp.quaternion.clone(), fov: persp.fov };
      if (orbitRef.current) orbitRef.current.enabled = false;
      s.setFrameloop('never');
      sceneClock.manual = true;
      setTransparent(!!transparent);
      s.setDpr(1);
      s.setSize(width, height);
      // let React commit the new size so the effect composer resizes its buffers
      await nextFrame();
      await wait(30);
      await nextFrame();
    };
    sceneApi.renderFrame = ({ path, t, time }) => {
      const s = get();
      const persp = s.camera as THREE.PerspectiveCamera;
      const pose = videoPose(path, t, s.size.width / s.size.height);
      persp.position.copy(pose.pos);
      persp.lookAt(pose.target);
      persp.fov = pose.fov;
      persp.aspect = s.size.width / s.size.height;
      persp.updateProjectionMatrix();
      sceneClock.t = time;
      s.advance(performance.now());
      return s.gl.domElement;
    };
    sceneApi.endManual = () => {
      const s = get();
      const persp = s.camera as THREE.PerspectiveCamera;
      sceneClock.manual = false;
      setTransparent(false);
      const sv = saved.current;
      if (sv) {
        s.setDpr(sv.dpr);
        s.setSize(sv.w, sv.h);
        persp.position.copy(sv.pos);
        persp.quaternion.copy(sv.quat);
        persp.fov = sv.fov;
        persp.aspect = sv.w / sv.h;
        persp.updateProjectionMatrix();
      }
      saved.current = null;
      if (orbitRef.current) orbitRef.current.enabled = true;
      s.setFrameloop('always');
    };
    sceneApi.capture = async ({ width, height, transparent }) => {
      const s = get();
      const persp = s.camera as THREE.PerspectiveCamera;
      const pos = persp.position.clone();
      const quat = persp.quaternion.clone();
      const fov = persp.fov;
      await sceneApi.beginManual({ width, height, transparent });
      try {
        persp.position.copy(pos);
        persp.quaternion.copy(quat);
        persp.fov = fov;
        persp.aspect = width / height;
        persp.updateProjectionMatrix();
        sceneClock.t = performance.now() / 1000;
        const st = get();
        st.advance(performance.now());
        st.advance(performance.now() + 16);
        const out = document.createElement('canvas');
        out.width = width;
        out.height = height;
        out.getContext('2d')!.drawImage(st.gl.domElement, 0, 0, width, height);
        return out;
      } finally {
        sceneApi.endManual();
      }
    };
    sceneApi.ready = true;
    return () => {
      sceneApi.ready = false;
    };
  }, [get, proxy, tree]);
  return null;
}

function Env() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.35;
    return () => {
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

function CameraRig({ mode, orbitRef, interacting, close }: { mode: CameraMode; orbitRef: React.RefObject<any>; interacting: boolean; close: boolean }) {
  const { camera, size } = useThree();
  const persp = camera as THREE.PerspectiveCamera;
  const first = useRef(true);
  useEffect(() => {
    const pose = referencePose(size.width / size.height);
    if (close && size.width >= size.height) pose.fov = CLOSE.fov;
    if (first.current || mode === 'orbit') {
      persp.fov = pose.fov;
      persp.updateProjectionMatrix();
    }
    if (first.current) {
      camera.position.copy(pose.pos);
      camera.lookAt(pose.target);
      first.current = false;
    }
  }, [size.width, size.height, close]);
  useFrame((s, dt) => {
    if (sceneClock.manual) return;
    if (mode === 'auto' || mode === 'showcase') {
      const t = s.clock.elapsedTime;
      const a = Math.sin(t * 0.12) * 0.55;
      const d = 5.6 + Math.sin(t * 0.07) * 0.8;
      _camGoal.set(Math.sin(a) * d, 1.6 + Math.sin(t * 0.09) * 0.25, Math.cos(a) * d);
      camera.position.lerp(_camGoal, 1 - Math.exp(-1.2 * Math.min(dt, 0.1)));
      camera.lookAt(TARGET);
    }
  });
  return (
    <OrbitControls
      ref={orbitRef}
      enabled={(mode === 'orbit' || mode === 'photo') && !interacting}
      target={close ? CLOSE.target : TARGET}
      minDistance={1.6}
      maxDistance={8.5}
      minPolarAngle={0.35}
      maxPolarAngle={1.62}
      minAzimuthAngle={-1.15}
      maxAzimuthAngle={1.15}
      enableDamping
      dampingFactor={0.08}
      screenSpacePanning
      makeDefault
    />
  );
}

function debugFlag(f: string) {
  return typeof location !== 'undefined' && (new URLSearchParams(location.search).get('debug') ?? '').includes(f);
}

/** `?debug=noshadow,nopost,noglow,nofilm` switches features off for render diagnostics. */
function debugQuality<T extends { shadows: boolean; post: boolean }>(q: T): T {
  const d = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('debug') ?? '' : '';
  if (!d) return q;
  return { ...q, shadows: d.includes('noshadow') ? false : q.shadows, post: d.includes('nopost') ? false : q.post };
}

function Post({ doc, quality, mode }: { doc: Doc3D; quality: Quality; mode: CameraMode }) {
  const q = debugQuality(QUALITY[quality]);
  const p = doc.post;
  const film = debugFlag('nofilm') ? 0 : p.film ?? FILM_DEFAULT;
  const gl = useThree((s) => s.gl);
  const composer = q.post || film > 0;
  // the composer tone-maps itself; without it the renderer has to
  useEffect(() => {
    gl.toneMapping = composer ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  }, [gl, composer]);
  if (!composer) return null;
  if (!q.post) {
    // Low quality: only the unified film finish, no bloom / vignette passes
    return (
      <EffectComposer multisampling={0} enableNormalPass={false}>
        <SoftDiffusion strength={film} radius={0.8} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <FilmGrade strength={film} />
      </EffectComposer>
    );
  }
  return (
    <EffectComposer multisampling={q.antialias ? 4 : 0} enableNormalPass={false}>
      {/* always first: also sanitises the HDR buffer, even with the film finish off */}
      <SoftDiffusion strength={film} radius={1} />
      <Bloom intensity={p.bloom * 1.4} luminanceThreshold={1.15} luminanceSmoothing={0.25} mipmapBlur radius={0.75} />
      {p.dof && q.dof && mode === 'photo' ? <DepthOfField focusDistance={0.012} focalLength={0.045} bokehScale={3} /> : <></>}
      <ColorTune warmth={p.warmth} saturation={0.05 + p.warmth * 0.1} exposure={1 + (p.exposure - 1) * 0.6} />
      <Vignette offset={0.32} darkness={p.vignette} eskil={false} />
      <Noise opacity={p.grain} premultiply />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      {film > 0 ? <FilmGrade strength={film} /> : <></>}
    </EffectComposer>
  );
}

function Lighting({ doc, q }: { doc: Doc3D; q: (typeof QUALITY)[Quality] }) {
  const tod = doc.room.timeOfDay;
  const warm = doc.post.warmth;
  const hemiSky = tod === 'day' ? '#f4f1ea' : tod === 'dusk' ? '#ffd9b8' : '#ffe3bd';
  // reference night is calibrated against the video. Enhanced night sits a little lower so fire and fairy
  // lights carry the room, which also keeps day clearly brighter without clipping white walls and floor.
  const cosy = doc.mode === 'enhanced' ? 0.6 : 1;
  const ambient = tod === 'day' ? 1.95 : tod === 'dusk' ? 1.05 : 0.85 * cosy;
  return (
    <group>
      <hemisphereLight args={[new THREE.Color(hemiSky).lerp(new THREE.Color('#ffb070'), Math.max(0, warm) * 0.3), '#5a2a1a', ambient]} />
      <directionalLight
        position={[2.2, 5.2, 5.5]}
        intensity={tod === 'day' ? 2.6 : tod === 'dusk' ? 1.6 : 1.35 * cosy}
        color={tod === 'day' ? '#fff6e8' : '#ffe2b8'}
        castShadow={q.shadows}
        shadow-mapSize={[q.shadowMapSize, q.shadowMapSize]}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-2}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
        shadow-radius={4}
      />
      {/* moon / daylight through the window */}
      <directionalLight position={[-3.5, 3.5, -6]} intensity={tod === 'day' ? 1.1 : tod === 'dusk' ? 0.8 : 0.35 * cosy} color={tod === 'day' ? '#e8f1ff' : tod === 'dusk' ? '#ffc58f' : '#9fb8ff'} />
      <pointLight position={[0, 3.2, 3.4]} intensity={tod === 'day' ? 2 : 4 * cosy} distance={9} decay={1.4} color="#ffe6c4" />
    </group>
  );
}

function TreeTurntable({ groupRef, children }: { groupRef: React.RefObject<THREE.Group | null>; children: React.ReactNode }) {
  useFrame((_, dt) => {
    const g = groupRef.current;
    if (!g) return;
    const target = treeTurn.target;
    if (sceneClock.manual) {
      g.rotation.y = target;
      return;
    }
    const diff = Math.atan2(Math.sin(target - g.rotation.y), Math.cos(target - g.rotation.y));
    if (Math.abs(diff) < 0.0005) {
      if (g.rotation.y !== target) g.rotation.y = target;
      return;
    }
    g.rotation.y += diff * (1 - Math.exp(-10 * Math.min(dt, 0.1)));
  });
  return <group ref={groupRef}>{children}</group>;
}

export interface SceneProps {
  doc: Doc3D;
  quality: Quality;
  cameraMode: CameraMode;
  selectedId?: string | null;
  hoverLevel?: number | null;
  ghost?: { design: OrnamentDesign; u: number; theta: number } | null;
  guestOrnaments?: { msg: PublicMessage; design: OrnamentDesign }[];
  movingId?: string | null;
  interacting?: boolean;
  onOrnamentDown?: (o: Ornament3D, e: PointerEvent) => void;
  onGuestOrnament?: (m: PublicMessage) => void;
  onToggleLevel?: (level: number) => void;
  onBackground?: () => void;
  onGiftClick?: (id: string) => void;
  /** closer framing for the short view above the reference-mode tray */
  closeFraming?: boolean;
}

export function Scene3D(props: SceneProps) {
  const { doc, quality } = props;
  const q = debugQuality(QUALITY[quality]);
  const orbitRef = useRef<any>(null);
  const treeGroupRef = useRef<THREE.Group | null>(null);
  const transparentRef = useRef(false);
  const roomRef = useRef<THREE.Group>(null);
  const setTransparent = (v: boolean) => {
    transparentRef.current = v;
    if (roomRef.current) roomRef.current.visible = !v;
  };
  return (
    <Canvas
      shadows={q.shadows ? 'soft' : false}
      dpr={q.dpr}
      gl={{ antialias: q.antialias && !q.post, preserveDrawingBuffer: true, alpha: true, powerPreference: 'high-performance' }}
      camera={{ fov: 40, near: 0.05, far: 60, position: [0, 1.72, 6.4] }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NoToneMapping; // Post sets the final value
        gl.toneMappingExposure = 1.05;
        gl.setClearColor('#000000', 0);
      }}
      onPointerMissed={() => props.onBackground?.()}
      data-testid="scene-3d"
      style={{ touchAction: 'none' }}
    >
      <Suspense fallback={null}>
        <Env />
        <Lighting doc={doc} q={q} />
        <group ref={roomRef}>
          <Room room={doc.room} shadows={q.shadows} lowMantel={doc.mode === 'reference'} />
          {doc.gifts.map((g) => (
            <GiftBox key={g.id} g={g} onClick={() => props.onGiftClick?.(g.id)} />
          ))}
          <TreeSkirt color={doc.tree.skirtColor} radius={doc.tree.radius} />
        </group>
        <TreeTurntable groupRef={treeGroupRef}>
          <Tree tree={doc.tree} needleScale={q.needleScale} shadows={q.shadows} />
          <TreeLights tree={doc.tree} lights={doc.lights} hoverLevel={props.hoverLevel ?? null} onToggle={props.onToggleLevel} />
          <TreeGlow tree={doc.tree} lights={doc.lights} enabled={quality !== 'low' && !debugFlag('noglow')} strength={doc.mode === 'reference' ? 0.35 : 1} />
          {doc.tree.topper === 'star' && <StarTopper tree={doc.tree} />}
          {doc.tree.topper === 'design' && doc.tree.topperDesignId && doc.designs[doc.tree.topperDesignId] && (
            <group position={[0, doc.tree.height + 0.3, 0.02]} scale={1.25 * (doc.tree.height / 3.1)}>
              <OrnamentModel design={doc.designs[doc.tree.topperDesignId]} upright />
            </group>
          )}
          {doc.ornaments.map((o) => {
            const d = doc.designs[o.designId];
            if (!d) return null;
            return (
              <HangingOrnament
                key={o.id}
                orn={o}
                design={d}
                tree={doc.tree}
                selected={props.selectedId === o.id}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  props.onOrnamentDown?.(o, e.nativeEvent);
                }}
              />
            );
          })}
          {props.guestOrnaments?.map(({ msg, design }) => (
            <HangingOrnament
              key={msg.id}
              orn={{ id: msg.id, designId: design.id, u: msg.placement?.u ?? 0.5, theta: msg.placement?.theta ?? 0, depth: 0, scale: msg.placement?.scale ?? 1, tilt: 0, spin: 0 }}
              design={design}
              tree={doc.tree}
              badge={msg.locked ? 'locked' : 'open'}
              onClick={(e) => {
                e.stopPropagation();
                props.onGuestOrnament?.(msg);
              }}
            />
          ))}
          {props.ghost && (
            <HangingOrnament orn={{ id: 'ghost', designId: props.ghost.design.id, u: props.ghost.u, theta: props.ghost.theta, depth: 0, scale: 1, tilt: 0, spin: 0 }} design={props.ghost.design} tree={doc.tree} ghost />
          )}
        </TreeTurntable>
        <Post doc={doc} quality={quality} mode={props.cameraMode} />
      </Suspense>
      <CameraRig mode={props.cameraMode} orbitRef={orbitRef} interacting={!!props.interacting} close={!!props.closeFraming} />
      <Bridge tree={doc.tree} setTransparent={setTransparent} orbitRef={orbitRef} treeGroupRef={treeGroupRef} />
    </Canvas>
  );
}

export { FOLIAGE_BOTTOM, sceneTime };
