import { useMemo } from 'react';
import type { Quality } from '@cw/shared';
import { Scene3D } from '../../three/Scene';
import { homeDoc } from '../Home';
import { STARTER_DESIGNS, referenceArrangement } from '../../three/defaultDesigns';

/** Read-only living room behind the home page, slowly drifting on the auto camera. */
export default function HomeScene({ quality }: { quality: Quality }) {
  const doc = useMemo(() => {
    const d = homeDoc();
    const byId = Object.fromEntries(STARTER_DESIGNS.map((s) => [s.design.id, s.design]));
    referenceArrangement().forEach((p, i) => {
      const des = byId[p.designId];
      if (!des) return;
      d.designs[des.id] = des;
      d.ornaments.push({ id: 'h' + i, designId: des.id, u: p.u, theta: p.theta, depth: 0, scale: 1, tilt: 0, spin: 0 });
    });
    return d;
  }, []);
  return (
    <div className="pointer-events-none h-full w-full">
      <Scene3D doc={doc} quality={quality} cameraMode="showcase" />
    </div>
  );
}
