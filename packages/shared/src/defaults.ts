import { THEMES_2D } from './assets/themes';
import { DEFAULT_FILTERS, type Doc2D, type Doc3D, type Gift3D, type OrnamentDesign, type OrnamentType } from './types';

export function uid(prefix = ''): string {
  const a = new Uint8Array(9);
  globalThis.crypto.getRandomValues(a);
  return prefix + Array.from(a, (b) => 'abcdefghijkmnopqrstuvwxyz23456789'[b % 33]).join('');
}

export function newDesign(type: OrnamentType, patch: Partial<OrnamentDesign> = {}): OrnamentDesign {
  return {
    id: uid('d_'),
    name: '',
    type,
    image: null,
    assetId: null,
    text: '',
    font: 'Fredoka',
    mask: type === 'glassBall' || type === 'petPhoto' ? 'circle' : 'none',
    strokeWidth: type === 'memeStandee' ? 6 : 0,
    strokeColor: '#ffffff',
    opacity: 1,
    filters: { ...DEFAULT_FILTERS },
    shadow: 0.35,
    glow: 0,
    glowColor: '#ffe9a0',
    material: type === 'glassBall' ? 'glass' : type === 'woodSign' ? 'wood' : type === 'metalTag' ? 'metal' : type === 'acrylic' ? 'acrylic' : type === 'plush' ? 'felt' : 'glossy',
    thickness: type === 'memeStandee' || type === 'photoTag' ? 0.15 : 0.5,
    hangPoint: { x: 0.5, y: 0 },
    baseColor: type === 'stocking' ? '#E8B83A' : type === 'star' ? '#C8102E' : type === 'glassBall' ? '#C8102E' : '#C8102E',
    accentColor: '#D4A72C',
    createdAt: new Date().toISOString(),
    ...patch,
  };
}

const giftDefaults: Omit<Gift3D, 'id'>[] = [
  { x: -0.95, z: 0.55, w: 0.42, h: 0.34, d: 0.42, rotation: 0.25, paper: '#8E1B2C', pattern: 'plain', ribbon: '#E0B040' },
  { x: -0.5, z: 0.95, w: 0.32, h: 0.4, d: 0.32, rotation: -0.2, paper: '#C8102E', pattern: 'plaid', ribbon: '#E0B040' },
  { x: 0.55, z: 0.9, w: 0.48, h: 0.3, d: 0.4, rotation: 0.35, paper: '#D41F30', pattern: 'dots', ribbon: '#F4EBDD' },
  { x: 1.0, z: 0.35, w: 0.34, h: 0.28, d: 0.34, rotation: -0.4, paper: '#C8102E', pattern: 'stripes', ribbon: '#F4EBDD' },
  { x: 0.05, z: 1.15, w: 0.3, h: 0.22, d: 0.3, rotation: 0.1, paper: '#B3202A', pattern: 'stars', ribbon: '#E0B040' },
];

export function defaultDoc3D(mode: 'reference' | 'enhanced' = 'reference'): Doc3D {
  return {
    version: 1,
    mode,
    room: {
      wallpaper: 'stripes',
      // reference: warm olive-cream wallpaper sampled from the video frames
      wallColor: mode === 'reference' ? '#BEA366' : '#E9DFBF',
      floor: mode === 'reference' ? 'walnut' : 'oak',
      rug: 'persian',
      curtainColor: mode === 'reference' ? '#940900' : '#A3121E',
      sofaColor: mode === 'reference' ? '#AC1004' : '#A3151F',
      fireplace: true,
      fireIntensity: 1,
      garland: true,
      stockings: true,
      wreath: mode === 'enhanced',
      timeOfDay: 'night',
      snowOutside: true,
    },
    tree: {
      height: 3.1,
      radius: 1.25,
      density: mode === 'reference' ? 1.3 : 1,
      tiers: 9,
      needleColor: mode === 'reference' ? '#617838' : '#3F6A2C',
      frost: 0,
      skirtColor: '#B0141F',
      topper: 'star',
      topperDesignId: null,
    },
    lights: {
      levels: [true, true, true, true, true],
      palette: 'multi',
      blink: 'twinkle',
      brightness: 1,
    },
    ornaments: [],
    designs: {},
    gifts: giftDefaults.map((g, i) => ({ ...g, id: 'gift_' + i })),
    post: {
      bloom: mode === 'enhanced' ? 0.75 : 0.45,
      vignette: mode === 'enhanced' ? 0.45 : 0.25,
      dof: false,
      exposure: mode === 'reference' ? 0.9 : 1,
      grain: mode === 'enhanced' ? 0.04 : 0,
      warmth: mode === 'reference' ? 0.3 : 0.15,
      film: 0.6,
    },
  };
}

export const SCENE_PRESETS_3D: { id: string; name: { en: string; zh: string; ja: string }; apply: (d: Doc3D) => Doc3D }[] = [
  { id: 'reference', name: { en: 'Reference Room', zh: '參考房間', ja: 'リファレンス' }, apply: (d) => ({ ...d, mode: 'reference', room: defaultDoc3D('reference').room, post: defaultDoc3D('reference').post }) },
  { id: 'cozy-night', name: { en: 'Cozy Night', zh: '溫馨夜晚', ja: 'あたたかい夜' }, apply: (d) => ({ ...d, mode: 'enhanced', room: { ...d.room, timeOfDay: 'night', fireIntensity: 1.2, wreath: true }, lights: { ...d.lights, palette: 'warm', blink: 'breathe' }, post: { ...d.post, bloom: 0.9, vignette: 0.5, warmth: 0.3 } }) },
  { id: 'snowy-morning', name: { en: 'Snowy Morning', zh: '雪日早晨', ja: '雪の朝' }, apply: (d) => ({ ...d, mode: 'enhanced', room: { ...d.room, timeOfDay: 'day', wallpaper: 'plain', wallColor: '#EDE6D6', curtainColor: '#2F5D4E' }, tree: { ...d.tree, frost: 0.45 }, lights: { ...d.lights, palette: 'cool', blink: 'steady' }, post: { ...d.post, bloom: 0.3, warmth: -0.05 } }) },
  { id: 'golden-dusk', name: { en: 'Golden Dusk', zh: '金色黃昏', ja: '黄金の夕暮れ' }, apply: (d) => ({ ...d, mode: 'enhanced', room: { ...d.room, timeOfDay: 'dusk', wallpaper: 'damask', wallColor: '#D9C49A' }, lights: { ...d.lights, palette: 'gold', blink: 'twinkle' }, post: { ...d.post, bloom: 0.8, warmth: 0.4 } }) },
  { id: 'nordic-cabin', name: { en: 'Nordic Cabin', zh: '北歐木屋', ja: '北欧キャビン' }, apply: (d) => ({ ...d, mode: 'enhanced', room: { ...d.room, wallpaper: 'wood', floor: 'walnut', rug: 'round', curtainColor: '#E9E2D2', sofaColor: '#5B6B73' }, tree: { ...d.tree, needleColor: '#2E5A3E', frost: 0.2, skirtColor: '#E9E2D2' }, lights: { ...d.lights, palette: 'warm' } }) },
  { id: 'tartan-lodge', name: { en: 'Tartan Lodge', zh: '格紋山屋', ja: 'タータンロッジ' }, apply: (d) => ({ ...d, mode: 'enhanced', room: { ...d.room, wallpaper: 'plaid', wallColor: '#7A1E22', curtainColor: '#1F4D3A', sofaColor: '#2A3A2E' }, lights: { ...d.lights, palette: 'red-green' } }) },
];

export function defaultDoc2D(themeId = 'pink-sweet'): Doc2D {
  const t = THEMES_2D.find((x) => x.id === themeId) ?? THEMES_2D[0];
  return {
    version: 1,
    width: 1080,
    height: 1350,
    themeId: t.id,
    tree: { style: t.treeStyle, scale: 1, x: 0.5, y: 0.82, colorA: t.palette.treeA, colorB: t.palette.treeB, tiers: 4, width: 1, show: true },
    background: { scene: t.scene, sky: t.palette.sky, ground: t.palette.ground, snowGround: true },
    nodes: [],
    lights: { enabled: true, colors: t.lights, speed: 1, count: 36 },
    snow: { enabled: true, density: 0.5, speed: 1 },
    card: { enabled: false, title: 'Merry Christmas', message: '', signature: '', font: t.font },
    designs: {},
  };
}
