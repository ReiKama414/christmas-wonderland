export const FONTS = ['Fredoka', 'Nunito', 'Gaegu', 'Caveat', 'Huninn', 'Zen Maru Gothic', 'Press Start 2P'];

// Fonts that earlier versions offered; saved works may still name them.
const RETIRED: Record<string, string> = {
  'DM Serif Display': 'Fredoka',
  'Cinzel Decorative': 'Fredoka',
  'Mountains of Christmas': 'Gaegu',
  Pacifico: 'Caveat',
};

/** Font to show for a stored font name. */
export function fontName(stored: string | undefined): string {
  if (!stored) return FONTS[0];
  const name = RETIRED[stored] ?? stored;
  return FONTS.includes(name) ? name : FONTS[0];
}
