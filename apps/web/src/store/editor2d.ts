import { create } from 'zustand';
import { applyOp, defaultDoc2D, uid, type Doc2D, type DocOp, type Node2D, type PublicMessage, type Role, type WorkMeta } from '@cw/shared';

interface Editor2D {
  doc: Doc2D;
  past: Doc2D[];
  future: Doc2D[];
  selection: string[];
  role: Role;
  meta: WorkMeta | null;
  messages: PublicMessage[];
  playing: boolean;
  snapping: boolean;
  sender: ((op: DocOp, transient?: boolean) => void) | null;
  set: (p: Partial<Editor2D>) => void;
  load: (doc: Doc2D) => void;
  commit: (op: DocOp | DocOp[], opts?: { transient?: boolean; history?: boolean }) => void;
  remote: (op: DocOp) => void;
  undo: () => Doc2D | null;
  redo: () => Doc2D | null;
}

let lastKey = '';
let lastAt = 0;
const keyOf = (ops: DocOp[]) => (ops.length === 1 ? (ops[0].k === 'patch' ? 'p:' + ops[0].key : ops[0].k === 'node.upsert' ? 'n:' + ops[0].node.id : '') : '');

export const useEditor2D = create<Editor2D>((set, get) => ({
  doc: defaultDoc2D(),
  past: [],
  future: [],
  selection: [],
  role: 'owner',
  meta: null,
  messages: [],
  playing: true,
  snapping: true,
  sender: null,
  set: (p) => set(p),
  load: (doc) => set({ doc, past: [], future: [], selection: [] }),
  commit: (opOrOps, opts = {}) => {
    const ops = Array.isArray(opOrOps) ? opOrOps : [opOrOps];
    const before = get().doc;
    let doc = before;
    const applied: DocOp[] = [];
    for (const op of ops) {
      const next = applyOp(doc, op);
      if (next) {
        doc = next;
        applied.push(op);
      }
    }
    if (!applied.length) return;
    let history = opts.history !== false && !opts.transient;
    const k = keyOf(applied);
    const now = Date.now();
    if (history && k && k === lastKey && now - lastAt < 700) history = false;
    if (opts.history !== false && !opts.transient) {
      lastKey = k;
      lastAt = now;
    }
    set({ doc, past: history ? [...get().past, before].slice(-100) : get().past, future: history ? [] : get().future });
    const send = get().sender;
    if (send) applied.forEach((op) => send(op, opts.transient));
  },
  remote: (op) => {
    const next = applyOp(get().doc, op);
    if (next) set({ doc: next });
  },
  undo: () => {
    const { past, doc, future } = get();
    const prev = past[past.length - 1];
    if (!prev) return null;
    set({ doc: prev, past: past.slice(0, -1), future: [doc, ...future], selection: [] });
    lastKey = '';
    return prev;
  },
  redo: () => {
    const { past, doc, future } = get();
    const next = future[0];
    if (!next) return null;
    set({ doc: next, past: [...past, doc], future: future.slice(1), selection: [] });
    lastKey = '';
    return next;
  },
}));

// ------------------------------------------------------------------ node helpers
export function findNode(nodes: Node2D[], id: string): Node2D | undefined {
  for (const n of nodes) {
    if (n.id === id) return n;
    if (n.type === 'group') {
      const c = findNode(n.children, id);
      if (c) return c;
    }
  }
}

export function cloneNode(n: Node2D, dx = 30, dy = 30): Node2D {
  const c = JSON.parse(JSON.stringify(n)) as Node2D;
  const reid = (x: Node2D) => {
    x.id = uid('n_');
    if (x.type === 'group') x.children.forEach(reid);
  };
  reid(c);
  c.x += dx;
  c.y += dy;
  return c;
}

/** Axis-aligned bounds of a node in doc space (rotation-aware). */
export function nodeBounds(n: Node2D): { x: number; y: number; w: number; h: number } {
  let w = 0,
    h = 0;
  if (n.type === 'group') {
    const bs = n.children.map(nodeBounds);
    if (!bs.length) return { x: n.x, y: n.y, w: 0, h: 0 };
    const x0 = Math.min(...bs.map((b) => b.x)),
      y0 = Math.min(...bs.map((b) => b.y));
    const x1 = Math.max(...bs.map((b) => b.x + b.w)),
      y1 = Math.max(...bs.map((b) => b.y + b.h));
    return transformRect(n, x0, y0, x1 - x0, y1 - y0);
  }
  if (n.type === 'text') {
    w = n.width;
    h = n.fontSize * 1.2 * n.text.split('\n').length;
  } else {
    w = n.width;
    h = n.height;
  }
  return transformRect(n, 0, 0, w, h);
}

function transformRect(n: Node2D, lx: number, ly: number, w: number, h: number) {
  const a = (n.rotation * Math.PI) / 180;
  const pts = [
    [lx, ly],
    [lx + w, ly],
    [lx, ly + h],
    [lx + w, ly + h],
  ].map(([x, y]) => {
    const sx = x * n.scaleX,
      sy = y * n.scaleY;
    return [n.x + sx * Math.cos(a) - sy * Math.sin(a), n.y + sx * Math.sin(a) + sy * Math.cos(a)];
  });
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

// read-only handle for automated tests and debugging
if (typeof window !== "undefined") (window as unknown as Record<string, unknown>).__cwEditor2D = useEditor2D;
