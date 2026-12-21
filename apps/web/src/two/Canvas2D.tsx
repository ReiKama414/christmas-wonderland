import { fontName } from '../lib/fonts';
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import Konva from 'konva';
import { Group, Image as KImage, Layer, Line, Path, Rect, Shape, Stage, Text as KText, Transformer } from 'react-konva';
import { assetDataUrl, type Doc2D, type Node2D, type PublicMessage } from '@cw/shared';
import { loadImage, svgDataUrl } from '../lib/compose';
import { sceneSvg, treeSvg } from './painters';
import { TREE_H, TREE_W, drawCard, drawLights, drawSnow, treeRect, wishSrc } from './render';

function useImg(src: string | null | undefined) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    let live = true;
    if (!src) return setImg(null);
    loadImage(src)
      .then((i) => live && setImg(i))
      .catch(() => live && setImg(null));
    return () => {
      live = false;
    };
  }, [src]);
  return img;
}

export interface Canvas2DHandle {
  stage: () => Konva.Stage | null;
  toDoc: (clientX: number, clientY: number) => { x: number; y: number } | null;
}

interface Props {
  doc: Doc2D;
  editable: boolean;
  selection?: string[];
  onSelect?: (ids: string[], additive: boolean) => void;
  onNodeChange?: (node: Node2D, final: boolean) => void;
  onTreeMove?: (x: number, y: number) => void;
  onStageTap?: (p: { x: number; y: number }) => void;
  onDropAsset?: (p: { x: number; y: number }, data: { assetId?: string; custom?: string }) => void;
  wishes?: PublicMessage[];
  onWishClick?: (m: PublicMessage) => void;
  ghost?: { x: number; y: number; src: string } | null;
  playing?: boolean;
  snapping?: boolean;
  zoom?: number;
}

const SNAP = 7;

function NodeView({ n, editable, onSelect, onChange, onDragMove, top }: { n: Node2D; editable: boolean; onSelect?: (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => void; onChange?: (n: Node2D, final: boolean) => void; onDragMove?: (e: Konva.KonvaEventObject<DragEvent>) => void; top: boolean }) {
  const src = n.type === 'sticker' ? assetDataUrl(n.assetId) : n.type === 'image' ? n.src : null;
  const img = useImg(src);
  const common = {
    id: n.id,
    name: top ? 'node' : 'child',
    x: n.x,
    y: n.y,
    rotation: n.rotation,
    scaleX: n.scaleX,
    scaleY: n.scaleY,
    opacity: n.opacity,
    visible: !n.hidden,
    draggable: top && editable && !n.locked,
    listening: top,
    onMouseDown: top ? onSelect : undefined,
    onTouchStart: top ? onSelect : undefined,
    onDragMove: top ? onDragMove : undefined,
    onDragEnd: top
      ? (e: Konva.KonvaEventObject<DragEvent>) => {
          onChange?.({ ...n, x: e.target.x(), y: e.target.y() }, true);
        }
      : undefined,
    onTransformEnd: top
      ? (e: Konva.KonvaEventObject<Event>) => {
          const t = e.target;
          onChange?.({ ...n, x: t.x(), y: t.y(), rotation: t.rotation(), scaleX: t.scaleX(), scaleY: t.scaleY() }, true);
        }
      : undefined,
  };
  if (n.type === 'group')
    return (
      <Group {...common}>
        {n.children.map((c) => (
          <NodeView key={c.id} n={c} editable={false} top={false} />
        ))}
      </Group>
    );
  if (n.type === 'text')
    return <KText {...common} text={n.text} fontFamily={`${fontName(n.fontFamily)}, "Huninn", sans-serif`} fontSize={n.fontSize} fill={n.fill} stroke={n.strokeWidth > 0 ? n.stroke : undefined} strokeWidth={n.strokeWidth * 2} fillAfterStrokeEnabled lineJoin="round" align={n.align} width={n.width} lineHeight={1.2} />;
  return <KImage {...common} image={img ?? undefined} width={n.width} height={n.height} />;
}

function Wish({ m, onClick, scale }: { m: PublicMessage; onClick?: (m: PublicMessage) => void; scale: number }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    wishSrc(m).then(setSrc);
  }, [m.id, m.placement]);
  const img = useImg(src);
  const p = m.placement;
  if (!p || !img) return null;
  const s = 110 * (p.scale ?? 1) * scale;
  return (
    <Group x={p.x ?? 0} y={p.y ?? 0} onClick={() => onClick?.(m)} onTap={() => onClick?.(m)} name="wish" id={'wish-' + m.id}>
      <KImage image={img} x={-s / 2} y={-s / 2} width={s} height={s} shadowColor="#000" shadowBlur={8} shadowOpacity={0.25} shadowOffsetY={3} />
      {m.isSecret && (
        <Group x={s * 0.32} y={-s * 0.42}>
          <Rect width={26} height={26} offsetX={13} offsetY={13} cornerRadius={13} fill={m.locked ? '#2a1c14' : '#1f4d3a'} stroke="#fbf4e4" strokeWidth={2} />
          <Path data={m.locked ? 'M6 11h12v10H6zM8 11V7a4 4 0 018 0v4' : 'M4 6h16v12H4zM4 6l8 7 8-7'} x={-8.4} y={-8.4} scaleX={0.7} scaleY={0.7} stroke="#fbf4e4" strokeWidth={2.4} lineJoin="round" listening={false} />
        </Group>
      )}
    </Group>
  );
}

export const Canvas2D = forwardRef<Canvas2DHandle, Props>(function Canvas2D(props, ref) {
  const { doc, editable, selection = [] } = props;
  const wrap = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const trRef = useRef<Konva.Transformer>(null);
  const fxRef = useRef<Konva.Layer>(null);
  const snowRef = useRef<Konva.Layer>(null);
  const [box, setBox] = useState({ w: 800, h: 600 });
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] });
  const [marquee, setMarquee] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const time = useRef(0);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setBox({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const fit = Math.min(box.w / doc.width, box.h / doc.height) * 0.96 * (props.zoom ?? 1);
  const ox = (box.w - doc.width * fit) / 2;
  const oy = (box.h - doc.height * fit) / 2;

  const sceneUrl = useMemo(() => svgDataUrl(sceneSvg(doc.background, doc.themeId, doc.width, doc.height)), [doc.background, doc.themeId, doc.width, doc.height]);
  const treeUrl = useMemo(() => (doc.tree.show ? svgDataUrl(treeSvg(doc.tree, doc.themeId, TREE_W, TREE_H)) : null), [doc.tree, doc.themeId]);
  const sceneImg = useImg(sceneUrl);
  const treeImg = useImg(treeUrl);
  const tr = treeRect(doc);
  const ghostImg = useImg(props.ghost?.src);

  useImperativeHandle(ref, () => ({
    stage: () => stageRef.current,
    toDoc: (cx, cy) => {
      const r = wrap.current?.getBoundingClientRect();
      if (!r) return null;
      const x = (cx - r.left - ox) / fit,
        y = (cy - r.top - oy) / fit;
      if (x < 0 || y < 0 || x > doc.width || y > doc.height) return null;
      return { x, y };
    },
  }));

  // animate lights & snow
  useEffect(() => {
    const layer = fxRef.current;
    if (!layer) return;
    const anim = new Konva.Animation((frame) => {
      if (!frame) return;
      time.current += frame.timeDiff / 1000;
    }, [layer, snowRef.current].filter(Boolean) as Konva.Layer[]);
    if (props.playing !== false) anim.start();
    return () => {
      anim.stop();
    };
  }, [props.playing]);

  // attach transformer to selected top-level nodes
  useEffect(() => {
    const tr = trRef.current;
    const st = stageRef.current;
    if (!tr || !st) return;
    const nodes = selection
      .map((id) => st.findOne('#' + id))
      .filter((n): n is Konva.Node => !!n && n.name() === 'node' && n.draggable());
    tr.nodes(nodes);
    tr.getLayer()?.batchDraw();
  }, [selection, doc.nodes]);

  const select = (id: string) => (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (!editable) return;
    e.cancelBubble = true;
    const additive = (e.evt as MouseEvent).shiftKey || (e.evt as MouseEvent).ctrlKey || (e.evt as MouseEvent).metaKey;
    if (!additive && selection.includes(id)) return;
    props.onSelect?.([id], additive);
  };

  const snapMove = (e: Konva.KonvaEventObject<DragEvent>) => {
    if (!props.snapping) return setGuides({ v: [], h: [] });
    const node = e.target;
    const layer = node.getLayer()!;
    const r = node.getClientRect({ relativeTo: layer as any });
    const vs = [0, doc.width / 2, doc.width, tr.x + tr.w / 2];
    const hs = [0, doc.height / 2, doc.height];
    layer.find('.node').forEach((o) => {
      if (o === node || trRef.current?.nodes().includes(o)) return;
      const b = o.getClientRect({ relativeTo: layer as any });
      vs.push(b.x, b.x + b.width / 2, b.x + b.width);
      hs.push(b.y, b.y + b.height / 2, b.y + b.height);
    });
    const tol = SNAP / fit;
    const gv: number[] = [],
      gh: number[] = [];
    let dx = 0,
      dy = 0;
    for (const [edge, off] of [
      [r.x, 0],
      [r.x + r.width / 2, r.width / 2],
      [r.x + r.width, r.width],
    ] as const) {
      const hit = vs.find((v) => Math.abs(v - edge) < tol);
      if (hit !== undefined && !dx) {
        dx = hit - edge;
        gv.push(hit);
        void off;
      }
    }
    for (const edge of [r.y, r.y + r.height / 2, r.y + r.height]) {
      const hit = hs.find((v) => Math.abs(v - edge) < tol);
      if (hit !== undefined && !dy) {
        dy = hit - edge;
        gh.push(hit);
      }
    }
    if (dx || dy) node.position({ x: node.x() + dx, y: node.y() + dy });
    setGuides({ v: gv, h: gh });
  };

  const toDocPt = () => {
    const p = stageRef.current?.getPointerPosition();
    return p ? { x: (p.x - ox) / fit, y: (p.y - oy) / fit } : null;
  };

  return (
    <div
      ref={wrap}
      className="relative h-full w-full touch-none"
      data-testid="canvas-2d"
      onDragOver={(e) => editable && e.preventDefault()}
      onDrop={(e) => {
        if (!editable) return;
        e.preventDefault();
        const r = wrap.current!.getBoundingClientRect();
        const p = { x: (e.clientX - r.left - ox) / fit, y: (e.clientY - r.top - oy) / fit };
        const assetId = e.dataTransfer.getData('application/x-cw-asset');
        const custom = e.dataTransfer.getData('application/x-cw-custom');
        if (assetId || custom) props.onDropAsset?.(p, { assetId: assetId || undefined, custom: custom || undefined });
      }}
    >
      <Stage
        ref={stageRef}
        width={box.w}
        height={box.h}
        onMouseDown={(e) => {
          if (e.target === e.target.getStage() || e.target.name() === 'bg') {
            const p = toDocPt();
            if (editable && p) setMarquee({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
            if (editable && !(e.evt.shiftKey || e.evt.ctrlKey)) props.onSelect?.([], false);
          }
        }}
        onMouseMove={() => {
          if (!marquee) return;
          const p = toDocPt();
          if (p) setMarquee({ ...marquee, x1: p.x, y1: p.y });
        }}
        onMouseUp={(e) => {
          if (marquee) {
            const x0 = Math.min(marquee.x0, marquee.x1),
              x1 = Math.max(marquee.x0, marquee.x1),
              y0 = Math.min(marquee.y0, marquee.y1),
              y1 = Math.max(marquee.y0, marquee.y1);
            if (x1 - x0 > 6 && y1 - y0 > 6) {
              const layer = stageRef.current!.findOne('.nodes') as Konva.Layer;
              const ids = layer
                .find('.node')
                .filter((n) => {
                  if (!n.draggable()) return false;
                  const b = n.getClientRect({ relativeTo: layer as any });
                  return b.x < x1 && b.x + b.width > x0 && b.y < y1 && b.y + b.height > y0;
                })
                .map((n) => n.id());
              props.onSelect?.(ids, e.evt.shiftKey);
            }
            setMarquee(null);
          }
        }}
        onClick={(e) => {
          if (e.target === e.target.getStage() || e.target.name() === 'bg' || e.target.name() === 'tree') {
            const p = toDocPt();
            if (p && props.onStageTap) props.onStageTap(p);
          }
        }}
        onTap={(e) => {
          if (e.target === e.target.getStage() || e.target.name() === 'bg' || e.target.name() === 'tree') {
            const p = toDocPt();
            if (editable) props.onSelect?.([], false);
            if (p && props.onStageTap) props.onStageTap(p);
          }
        }}
      >
        <Layer x={ox} y={oy} scaleX={fit} scaleY={fit} listening>
          <Rect name="bg" width={doc.width} height={doc.height} fill={doc.background.sky} shadowColor="#000" shadowBlur={30} shadowOpacity={0.35} />
          {sceneImg && <KImage name="bg" image={sceneImg} width={doc.width} height={doc.height} />}
          {treeImg && (
            <KImage
              name="tree"
              image={treeImg}
              x={tr.x}
              y={tr.y}
              width={tr.w}
              height={tr.h}
              draggable={editable && !!props.onTreeMove}
              onDragEnd={(e) => props.onTreeMove?.((e.target.x() + tr.w / 2) / doc.width, (e.target.y() + tr.h * 0.98) / doc.height)}
            />
          )}
        </Layer>
        <Layer ref={fxRef} x={ox} y={oy} scaleX={fit} scaleY={fit} listening={false}>
          {doc.lights.enabled && doc.tree.show && <Shape sceneFunc={(ctx) => drawLights(ctx._context, doc, time.current)} />}
        </Layer>
        <Layer name="nodes" x={ox} y={oy} scaleX={fit} scaleY={fit}>
          {doc.nodes.map((n) => (
            <NodeView key={n.id} n={n} editable={editable} top onSelect={select(n.id)} onDragMove={snapMove} onChange={(nn, final) => (setGuides({ v: [], h: [] }), props.onNodeChange?.(nn, final))} />
          ))}
          {props.wishes?.map((m) => (
            <Wish key={m.id} m={m} onClick={props.onWishClick} scale={doc.width / 1080} />
          ))}
          {props.ghost && ghostImg && <KImage image={ghostImg} x={props.ghost.x - 55} y={props.ghost.y - 55} width={110} height={110} opacity={0.7} listening={false} />}
          {editable && (
            <Transformer
              ref={trRef}
              rotateEnabled
              keepRatio
              flipEnabled={false}
              anchorSize={10 / Math.max(0.5, fit) > 22 ? 22 : 10}
              anchorStroke="#2a1c14"
              anchorFill="#fbf4e4"
              borderStroke="#b3202a"
              borderDash={[6, 4]}
              rotationSnaps={[0, 45, 90, 135, 180, 225, 270, 315]}
              boundBoxFunc={(o, n) => (Math.abs(n.width) < 8 || Math.abs(n.height) < 8 ? o : n)}
            />
          )}
        </Layer>
        <Layer ref={snowRef} x={ox} y={oy} scaleX={fit} scaleY={fit} listening={false}>
          {doc.snow.enabled && <Shape sceneFunc={(ctx) => drawSnow(ctx._context, doc, time.current)} />}
          {doc.card.enabled && <Shape sceneFunc={(ctx) => drawCard(ctx._context, doc)} />}
          {guides.v.map((v, i) => (
            <Line key={'v' + i} points={[v, 0, v, doc.height]} stroke="#d9a441" strokeWidth={1.5 / fit} dash={[6 / fit, 4 / fit]} />
          ))}
          {guides.h.map((h, i) => (
            <Line key={'h' + i} points={[0, h, doc.width, h]} stroke="#d9a441" strokeWidth={1.5 / fit} dash={[6 / fit, 4 / fit]} />
          ))}
          {marquee && <Rect x={Math.min(marquee.x0, marquee.x1)} y={Math.min(marquee.y0, marquee.y1)} width={Math.abs(marquee.x1 - marquee.x0)} height={Math.abs(marquee.y1 - marquee.y0)} stroke="#b3202a" strokeWidth={1.5 / fit} dash={[6 / fit, 4 / fit]} fill="rgba(179,32,42,0.06)" />}
        </Layer>
      </Stage>
    </div>
  );
});
