// ---------------------------------------------------------------------------
// Core domain types shared by web client and server.
// ---------------------------------------------------------------------------

export type WorkKind = '2d' | '3d';
export type Visibility = 'public' | 'unlisted' | 'private';
export type Locale = 'zh-TW' | 'en' | 'ja';

/** Metadata that the server owns for every work. */
export interface WorkMeta {
  id: string;
  kind: WorkKind;
  title: string;
  ownerName: string;
  visibility: Visibility;
  /** Friends (anyone with the link) may hang ornaments / leave wishes. */
  allowDecorate: boolean;
  /** Messages must be approved by owner before they are publicly listed. */
  requireApproval: boolean;
  /** Default unlock time for secret wishes (ISO). null = unlocked immediately. */
  unlockAt: string | null;
  year: number;
  thumbnailUrl: string | null;
  createdAt: string;
  updatedAt: string;
  revision: number;
}

// ------------------------------- Ornaments --------------------------------

export const ORNAMENT_TYPES = [
  'photoTag',
  'memeStandee',
  'glassBall',
  'stocking',
  'frame',
  'acrylic',
  'woodSign',
  'metalTag',
  'star',
  'snowflake',
  'bow',
  'candy',
  'bell',
  'plush',
  'petPhoto',
  'heart',
  'envelope',
  'giftBox',
  'text',
] as const;
export type OrnamentType = (typeof ORNAMENT_TYPES)[number];

export type MaskShape = 'none' | 'circle' | 'rounded' | 'heart' | 'star' | 'arch' | 'hexagon' | 'scallop';
export type OrnamentMaterial = 'glossy' | 'matte' | 'metal' | 'glass' | 'wood' | 'acrylic' | 'felt' | 'paper';

export interface ImageFilters {
  brightness: number; // 1 = neutral
  contrast: number;
  saturate: number;
  hue: number; // degrees
  grayscale: number; // 0..1
  sepia: number; // 0..1
  blur: number; // px
}

export const DEFAULT_FILTERS: ImageFilters = {
  brightness: 1,
  contrast: 1,
  saturate: 1,
  hue: 0,
  grayscale: 0,
  sepia: 0,
  blur: 0,
};

/** A reusable custom ornament built in the Ornament Workshop. */
export interface OrnamentDesign {
  id: string;
  name: string;
  type: OrnamentType;
  /** Processed (cropped, cut-out, stroked) image. data: URL locally, https/relative URL once uploaded. */
  image: string | null;
  /** Library asset id used instead of / in addition to a photo. */
  assetId?: string | null;
  text?: string;
  font?: string;
  mask: MaskShape;
  strokeWidth: number;
  strokeColor: string;
  opacity: number;
  filters: ImageFilters;
  shadow: number; // 0..1
  glow: number; // 0..1
  glowColor: string;
  material: OrnamentMaterial;
  thickness: number; // 0..1
  hangPoint: { x: number; y: number }; // 0..1 relative to design box
  baseColor: string;
  accentColor: string;
  createdAt: string;
}

// ------------------------------- 3D document ------------------------------

export type TimeOfDay = 'night' | 'dusk' | 'day';
export type Quality = 'low' | 'medium' | 'high' | 'ultra';

export interface Ornament3D {
  id: string;
  designId: string; // key into Doc3D.designs
  /** Cylindrical coordinates on the tree surface: u = 0 (bottom) .. 1 (top). */
  u: number;
  theta: number; // radians around trunk
  depth: number; // 0 = on surface, positive = pushed into foliage
  scale: number;
  tilt: number; // radians, extra swing bias
  spin: number; // radians about hang axis
  addedBy?: string | null;
}

export interface Gift3D {
  id: string;
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  rotation: number;
  paper: string; // color
  pattern: 'plain' | 'stripes' | 'dots' | 'plaid' | 'stars';
  ribbon: string;
}

export interface Doc3D {
  version: 1;
  mode: 'reference' | 'enhanced';
  room: {
    wallpaper: 'stripes' | 'damask' | 'plaid' | 'wood' | 'plain';
    wallColor: string;
    floor: 'oak' | 'walnut' | 'tile';
    rug: 'persian' | 'round' | 'none';
    curtainColor: string;
    sofaColor: string;
    fireplace: boolean;
    fireIntensity: number;
    garland: boolean;
    stockings: boolean;
    wreath: boolean;
    timeOfDay: TimeOfDay;
    snowOutside: boolean;
  };
  tree: {
    height: number; // meters
    radius: number;
    density: number; // 0.4..1.6
    tiers: number;
    needleColor: string;
    frost: number; // 0..1 snow tips
    skirtColor: string;
    topper: 'star' | 'design' | 'bow' | 'none';
    topperDesignId?: string | null;
  };
  lights: {
    levels: boolean[]; // one per light-string level
    palette: 'multi' | 'warm' | 'cool' | 'red-green' | 'gold';
    blink: 'steady' | 'twinkle' | 'chase' | 'breathe';
    brightness: number;
  };
  ornaments: Ornament3D[];
  designs: Record<string, OrnamentDesign>;
  gifts: Gift3D[];
  post: {
    bloom: number;
    vignette: number;
    dof: boolean;
    exposure: number;
    grain: number;
    warmth: number;
    /** unified film finish (softening, halation, grade, grain), 0..1; missing in older documents */
    film?: number;
  };
}

// ------------------------------- 2D document ------------------------------

export interface NodeBase {
  id: string;
  name: string;
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
  locked: boolean;
  hidden: boolean;
}

export interface StickerNode extends NodeBase {
  type: 'sticker';
  assetId: string;
  width: number;
  height: number;
}
export interface ImageNode extends NodeBase {
  type: 'image';
  src: string;
  width: number;
  height: number;
  designId?: string | null;
}
export interface TextNode extends NodeBase {
  type: 'text';
  text: string;
  fontFamily: string;
  fontSize: number;
  fill: string;
  stroke: string;
  strokeWidth: number;
  align: 'left' | 'center' | 'right';
  width: number;
}
export interface GroupNode extends NodeBase {
  type: 'group';
  children: Node2D[];
}
export type Node2D = StickerNode | ImageNode | TextNode | GroupNode;

export interface Doc2D {
  version: 1;
  width: number;
  height: number;
  themeId: string;
  tree: {
    style: string; // theme tree painter id
    scale: number;
    x: number; // 0..1 of canvas width
    y: number; // 0..1 baseline
    colorA: string;
    colorB: string;
    tiers: number;
    width: number; // 0.5..1.5
    show: boolean;
  };
  background: {
    scene: string; // painter id
    sky: string;
    ground: string;
    snowGround: boolean;
  };
  nodes: Node2D[];
  lights: { enabled: boolean; colors: string[]; speed: number; count: number };
  snow: { enabled: boolean; density: number; speed: number };
  card: { enabled: boolean; title: string; message: string; signature: string; font: string };
  designs: Record<string, OrnamentDesign>;
  /** Present on 2D wish trees (friends hang a charm + a letter, opened on Christmas). */
  letters?: LetterTreeConfig;
}

export interface LetterTreeConfig {
  nickname: string;
  tree: string; // wish-tree style id
  sky: string; // backdrop id
  topper: string; // topper id
}

// ------------------------------- Messages ---------------------------------

export type MessageStatus = 'pending' | 'approved' | 'hidden';

export interface MessagePlacement {
  /** 2D: canvas coords. 3D: (u, theta) on tree. */
  x?: number;
  y?: number;
  u?: number;
  theta?: number;
  assetId?: string | null;
  designId?: string | null;
  design?: OrnamentDesign | null;
  scale?: number;
}

/** Message as delivered to clients. `body` is absent while locked. */
export interface PublicMessage {
  id: string;
  workId: string;
  authorName: string | null; // null = anonymous
  isSecret: boolean;
  locked: boolean;
  unlockAt: string | null;
  body?: string;
  placement: MessagePlacement | null;
  status: MessageStatus;
  createdAt: string;
  mine?: boolean;
  /** Wish-tree wishes are readable only by the owner; others get no body. */
  private?: boolean;
}

export type Role = 'owner' | 'editor' | 'decorator' | 'viewer';

export interface WorkEnvelope<D = Doc2D | Doc3D> {
  meta: WorkMeta;
  doc: D;
  role: Role;
}
