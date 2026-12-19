import { Suspense, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { OrnamentDesign } from '@cw/shared';
import { OrnamentModel } from './Ornaments';

function Env() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.6;
    return () => {
      env.dispose();
      pm.dispose();
    };
  }, [gl, scene]);
  return null;
}

/** Steps back until the whole ornament fits, so narrow previews don't cut off its sides. */
function FitCamera() {
  const { camera, size } = useThree();
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    camera.position.setLength(Math.min(2.1, Math.max(0.78, 0.54 / aspect)));
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  return null;
}

function Swing({ design, hang }: { design: OrnamentDesign; hang: boolean }) {
  const g = useRef<THREE.Group>(null);
  useFrame((s) => {
    if (!g.current) return;
    const t = s.clock.elapsedTime;
    g.current.rotation.z = hang ? Math.sin(t * 1.6) * 0.12 : 0;
    g.current.rotation.y = Math.sin(t * 0.5) * 0.5;
  });
  return (
    <group position={[0, 0.17, 0]}>
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[0.002, 0.002, 0.16, 4]} />
        <meshBasicMaterial color="#e9e2d2" />
      </mesh>
      <group ref={g}>
        <OrnamentModel design={design} />
      </group>
    </group>
  );
}

/** Live 3D preview of an ornament design, used by the Workshop. */
export default function OrnamentPreview({ design }: { design: OrnamentDesign }) {
  return (
    <Canvas dpr={[1, 2]} camera={{ position: [0, 0.02, 0.75], fov: 35 }} gl={{ antialias: true, preserveDrawingBuffer: true }} data-testid="ornament-preview-3d">
      <color attach="background" args={['#241811']} />
      <Suspense fallback={null}>
        <Env />
        <FitCamera />
        <hemisphereLight args={['#ffe3bd', '#3a1a10', 0.9]} />
        <directionalLight position={[1.5, 2, 2]} intensity={1.6} color="#fff1dc" />
        <pointLight position={[-1, 0.4, 0.8]} intensity={2} color="#ffb070" />
        <Swing design={design} hang />
      </Suspense>
      <OrbitControls enablePan={false} minDistance={0.35} maxDistance={2.4} target={[0, 0.02, 0]} />
    </Canvas>
  );
}
