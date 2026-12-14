// Collaborative document operations. Applied identically by server (authoritative) and clients (optimistic).
import type { Doc2D, Doc3D, Node2D, Ornament3D, OrnamentDesign } from './types';

export type DocOp =
  | { k: 'orn.add'; ornament: Ornament3D; design?: OrnamentDesign }
  | { k: 'orn.update'; id: string; patch: Partial<Ornament3D> }
  | { k: 'orn.remove'; id: string }
  | { k: 'orn.clear' }
  | { k: 'design.put'; design: OrnamentDesign }
  | { k: 'node.upsert'; node: Node2D; index?: number }
  | { k: 'node.remove'; id: string }
  | { k: 'nodes.order'; ids: string[] }
  | { k: 'patch'; key: string; value: unknown };

const PATCH_KEYS_3D = new Set(['room', 'tree', 'lights', 'gifts', 'post', 'mode']);
const PATCH_KEYS_2D = new Set(['tree', 'background', 'lights', 'snow', 'card', 'themeId', 'width', 'height']);

export function isDoc3D(doc: Doc2D | Doc3D): doc is Doc3D {
  return Array.isArray((doc as Doc3D).ornaments);
}

/** Returns a new document with the op applied, or null if the op is invalid for this doc. */
export function applyOp<D extends Doc2D | Doc3D>(doc: D, op: DocOp): D | null {
  if (isDoc3D(doc)) {
    const d = doc as Doc3D;
    switch (op.k) {
      case 'orn.add':
        if (d.ornaments.some((o) => o.id === op.ornament.id)) return null;
        if (d.ornaments.length >= 400) return null;
        return { ...d, ornaments: [...d.ornaments, op.ornament], designs: op.design ? { ...d.designs, [op.design.id]: op.design } : d.designs } as D;
      case 'orn.update':
        return { ...d, ornaments: d.ornaments.map((o) => (o.id === op.id ? { ...o, ...op.patch, id: o.id } : o)) } as D;
      case 'orn.remove':
        return { ...d, ornaments: d.ornaments.filter((o) => o.id !== op.id) } as D;
      case 'orn.clear':
        return d.ornaments.length ? ({ ...d, ornaments: [] as Ornament3D[] } as D) : null;
      case 'design.put':
        return { ...d, designs: { ...d.designs, [op.design.id]: op.design } } as D;
      case 'patch':
        if (!PATCH_KEYS_3D.has(op.key)) return null;
        return { ...d, [op.key]: op.value } as D;
      default:
        return null;
    }
  }
  const d = doc as Doc2D;
  switch (op.k) {
    case 'node.upsert': {
      const i = d.nodes.findIndex((n) => n.id === op.node.id);
      const nodes = [...d.nodes];
      if (i >= 0) nodes[i] = op.node;
      else if (nodes.length < 600) nodes.splice(op.index ?? nodes.length, 0, op.node);
      else return null;
      return { ...d, nodes } as D;
    }
    case 'node.remove':
      return { ...d, nodes: d.nodes.filter((n) => n.id !== op.id) } as D;
    case 'nodes.order': {
      const map = new Map(d.nodes.map((n) => [n.id, n]));
      const ordered = op.ids.map((id) => map.get(id)).filter(Boolean) as Node2D[];
      const rest = d.nodes.filter((n) => !op.ids.includes(n.id));
      return { ...d, nodes: [...ordered, ...rest] } as D;
    }
    case 'design.put':
      return { ...d, designs: { ...d.designs, [op.design.id]: op.design } } as D;
    case 'patch':
      if (!PATCH_KEYS_2D.has(op.key)) return null;
      return { ...d, [op.key]: op.value } as D;
    default:
      return null;
  }
}
