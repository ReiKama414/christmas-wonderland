import { newDesign, type OrnamentDesign, type OrnamentType } from '@cw/shared';

const d = (id: string, type: OrnamentType, assetId: string, patch: Partial<OrnamentDesign> = {}): OrnamentDesign => ({
  ...newDesign(type, { assetId, name: assetId, ...patch }),
  id,
  createdAt: '2026-01-01T00:00:00.000Z',
});

// photos are cut out bare, as in the video; only the drawn pets keep a sticker border
const photo: Partial<OrnamentDesign> = { strokeWidth: 0 };

/** The starter "box" — cut-out cat photos (as in the reference), then the illustrated pets. */
export const STARTER_DESIGNS: { tab: 'photo' | 'bauble' | 'bell' | 'star' | 'stocking'; design: OrnamentDesign }[] = [
  { tab: 'photo', design: d('starter-meme-shocked', 'memeStandee', 'meme-cat-shocked', photo) },
  { tab: 'photo', design: d('starter-meme-skeptical', 'memeStandee', 'meme-cat-skeptical', photo) },
  { tab: 'photo', design: d('starter-meme-screaming', 'memeStandee', 'meme-cat-screaming', photo) },
  { tab: 'photo', design: d('starter-meme-please', 'memeStandee', 'meme-cat-please', photo) },
  { tab: 'photo', design: d('starter-meme-blep', 'memeStandee', 'meme-cat-blep', photo) },
  { tab: 'photo', design: d('starter-meme-staring', 'memeStandee', 'meme-cat-staring', photo) },
  { tab: 'photo', design: d('starter-meme-chonky', 'memeStandee', 'meme-cat-chonky', photo) },
  { tab: 'photo', design: d('starter-meme-hands-up', 'memeStandee', 'meme-cat-hands-up', photo) },
  { tab: 'photo', design: d('starter-meme-slipper', 'memeStandee', 'meme-cat-slipper', photo) },
  { tab: 'photo', design: d('starter-meme-dramatic', 'memeStandee', 'meme-cat-dramatic', photo) },
  { tab: 'photo', design: d('starter-meme-unimpressed', 'memeStandee', 'meme-cat-unimpressed', photo) },
  { tab: 'photo', design: d('starter-meme-polite', 'memeStandee', 'meme-cat-polite', photo) },
  { tab: 'photo', design: d('starter-meme-side-eye', 'memeStandee', 'meme-cat-side-eye', photo) },
  { tab: 'photo', design: d('starter-meme-odd-eyed', 'memeStandee', 'meme-cat-odd-eyed', photo) },
  { tab: 'photo', design: d('starter-meme-annoyed', 'memeStandee', 'meme-cat-annoyed', photo) },
  { tab: 'photo', design: d('starter-meme-big-ears', 'memeStandee', 'meme-cat-big-ears', photo) },
  { tab: 'photo', design: d('starter-cat-gray', 'memeStandee', 'cat-gray-happy') },
  { tab: 'photo', design: d('starter-cat-white', 'memeStandee', 'cat-white-wow') },
  { tab: 'photo', design: d('starter-cat-black', 'memeStandee', 'cat-black-wow') },
  { tab: 'photo', design: d('starter-dog-beagle', 'memeStandee', 'dog-beagle-happy') },
  { tab: 'photo', design: d('starter-cat-calico', 'memeStandee', 'cat-calico-happy-hat') },
  { tab: 'photo', design: d('starter-dog-shiba', 'memeStandee', 'dog-shiba-wow') },
  { tab: 'photo', design: d('starter-cat-ginger', 'memeStandee', 'cat-ginger-happy-hat') },
  { tab: 'photo', design: d('starter-dog-pug', 'memeStandee', 'dog-pug-happy') },
  { tab: 'bauble', design: d('starter-ball-red', 'glassBall', 'cat-gray-happy-hat', { baseColor: '#C8102E', accentColor: '#D4A72C' }) },
  { tab: 'bauble', design: d('starter-ball-green', 'glassBall', 'dog-beagle-wow', { baseColor: '#1E6B47', accentColor: '#D4A72C' }) },
  { tab: 'bauble', design: d('starter-ball-gold', 'glassBall', 'cat-siamese-happy-hat', { baseColor: '#D4A72C', accentColor: '#F2EEE4', material: 'metal' }) },
  { tab: 'bell', design: d('starter-bell-gold', 'bell', 'cat-ginger-wow-hat', { baseColor: '#D4A72C', accentColor: '#C8102E' }) },
  { tab: 'bell', design: d('starter-bell-silver', 'bell', 'cat-white-happy-hat', { baseColor: '#B8C2CC', accentColor: '#C8102E' }) },
  { tab: 'star', design: d('starter-star-red', 'star', 'cat-black-happy-hat', { baseColor: '#C8102E', accentColor: '#D4A72C' }) },
  { tab: 'star', design: d('starter-star-gold', 'star', 'dog-poodle-happy', { baseColor: '#D4A72C', accentColor: '#F2EEE4' }) },
  { tab: 'stocking', design: d('starter-stocking-yellow', 'stocking', 'cat-gray-wow-hat', { baseColor: '#E8B83A', accentColor: '#D4A72C' }) },
  { tab: 'stocking', design: d('starter-stocking-white', 'stocking', 'cat-gray-wow-hat', { baseColor: '#F4EFE6', accentColor: '#D4A72C' }) },
  { tab: 'stocking', design: d('starter-stocking-pink', 'stocking', 'cat-gray-wow-hat', { baseColor: '#E77FA6', accentColor: '#D4A72C' }) },
];

/** A pre-decorated arrangement used by Reference Mode, approximating the reference video's density. */
export function referenceArrangement() {
  const picks = ['starter-meme-shocked', 'starter-meme-skeptical', 'starter-meme-screaming', 'starter-meme-please', 'starter-meme-blep', 'starter-meme-staring', 'starter-meme-chonky', 'starter-meme-hands-up', 'starter-meme-slipper', 'starter-meme-dramatic', 'starter-dog-shiba', 'starter-cat-calico', 'starter-ball-red', 'starter-ball-green', 'starter-bell-gold', 'starter-star-red'];
  const out: { designId: string; u: number; theta: number }[] = [];
  const rows = [
    [0.16, 7],
    [0.32, 6],
    [0.48, 5],
    [0.63, 4],
    [0.78, 2],
  ] as const;
  let k = 0;
  rows.forEach(([u, n], row) => {
    for (let i = 0; i < n; i++) {
      const spread = Math.PI * 0.84;
      const theta = -spread / 2 + (spread * (i + 0.5)) / n + (row % 2 ? 0.12 : -0.08);
      out.push({ designId: picks[k++ % picks.length], u: u + ((i % 2) - 0.5) * 0.04, theta });
    }
  });
  return out;
}
