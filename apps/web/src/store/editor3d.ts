import { create } from 'zustand';
import { applyOp, defaultDoc3D, type Doc3D, type DocOp, type OrnamentDesign, type PublicMessage, type Role, type WorkMeta } from '@cw/shared';

export type CameraMode = 'orbit' | 'auto' | 'photo' | 'showcase';
export type TrayDrag = { kind: 'design'; design: OrnamentDesign } | { kind: 'lights' } | null;

interface Editor3D {
  doc: Doc3D;
  past: Doc3D[];
  future: Doc3D[];
  selectedId: string | null;
  drag: TrayDrag;
  hoverLevel: number | null;
  cameraMode: CameraMode;
  uiHidden: boolean;
  localId: string | null;
  serverId: string | null;
  meta: WorkMeta | null;
  role: Role;
  messages: PublicMessage[];
  dirty: boolean;
  sender: ((op: DocOp, transient?: boolean) => void) | null;
  set: (p: Partial<Editor3D>) => void;
  load: (doc: Doc3D) => void;
  commit: (op: DocOp, opts?: { transient?: boolean; history?: boolean }) => void;
  remote: (op: DocOp) => void;
  undo: () => Doc3D | null;
  redo: () => Doc3D | null;
}

const LIMIT = 80;
// Slider drags emit many ops; coalesce consecutive edits of the same target into one undo step.
let lastKey = '';
let lastAt = 0;
const opKey = (op: DocOp) => (op.k === 'patch' ? 'p:' + op.key : op.k === 'orn.update' ? 'o:' + op.id : op.k === 'design.put' ? 'd:' + op.design.id : '');

export const useEditor3D = create<Editor3D>((set, get) => ({
  doc: defaultDoc3D('reference'),
  past: [],
  future: [],
  selectedId: null,
  drag: null,
  hoverLevel: null,
  cameraMode: 'orbit',
  uiHidden: false,
  localId: null,
  serverId: null,
  meta: null,
  role: 'owner',
  messages: [],
  dirty: false,
  sender: null,
  set: (p) => set(p),
  load: (doc) => set({ doc, past: [], future: [], selectedId: null, dirty: false }),
  commit: (op, opts = {}) => {
    const { doc, past } = get();
    const next = applyOp(doc, op);
    if (!next) return;
    let history = opts.history !== false && !opts.transient;
    const key = opKey(op);
    const now = Date.now();
    if (history && key && key === lastKey && now - lastAt < 700) history = false;
    if (opts.history !== false && !opts.transient) {
      lastKey = key;
      lastAt = now;
    }
    set({ doc: next, past: history ? [...past, doc].slice(-LIMIT) : past, future: history ? [] : get().future, dirty: true });
    get().sender?.(op, opts.transient);
  },
  remote: (op) => {
    const next = applyOp(get().doc, op);
    if (next) set({ doc: next });
  },
  undo: () => {
    const { past, doc, future } = get();
    const prev = past[past.length - 1];
    if (!prev) return null;
    set({ doc: prev, past: past.slice(0, -1), future: [doc, ...future], dirty: true });
    return prev;
  },
  redo: () => {
    const { past, doc, future } = get();
    const next = future[0];
    if (!next) return null;
    set({ doc: next, past: [...past, doc], future: future.slice(1), dirty: true });
    return next;
  },
}));

/** Deterministic scene clock so video export renders identical frames regardless of speed. */
export const sceneClock = { manual: false, t: 0 };
export const sceneTime = (elapsed: number) => (sceneClock.manual ? sceneClock.t : elapsed);

/** Mutable target yaw (radians) for the 3D tree turntable so dragging the slider triggers zero React re-renders in Scene3D. */
export const treeTurn = { target: 0 };

// read-only handle for automated tests and debugging
if (typeof window !== "undefined") (window as unknown as Record<string, unknown>).__cwEditor3D = useEditor3D;
