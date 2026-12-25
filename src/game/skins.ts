import { SkinDef, SkinId } from './types';

export const MOON_UPI_ID = '8319070231@fam';
export const MOON_UNLOCK_CODE = '@#k@ushal~game~dev#';

export const SKINS: SkinDef[] = [
  {
    id: 'goat',
    name: 'Oak Goat',
    tagline: 'Birch stilts · Ochre scarf',
    bodyMain: '#F7EFE0',
    bodyAccent: '#CFA26C',
    scarf: '#B84A27',
    scarfStitch: '#FAF0DA',
    stiltLight: '#F3EBD8',
    stiltDark: '#D8CEB6',
    hornColor: '#9C7248',
    outline: '#3B2C20',
  },
  {
    id: 'fox',
    name: 'Moss Fox',
    tagline: 'Bamboo stilts · Forest scarf',
    bodyMain: '#D46B34',
    bodyAccent: '#FAF0DF',
    scarf: '#2E5E4E',
    scarfStitch: '#EBD9B4',
    stiltLight: '#C5C77B',
    stiltDark: '#9BA057',
    hornColor: '#3B2C20',
    outline: '#352218',
  },
  {
    id: 'stag',
    name: 'Amber Stag',
    tagline: 'Walnut stilts · Slate cloak',
    bodyMain: '#B98756',
    bodyAccent: '#E7CFAF',
    scarf: '#3B5668',
    scarfStitch: '#F2CA7E',
    stiltLight: '#7D5538',
    stiltDark: '#5B3D28',
    hornColor: '#E5CFA8',
    outline: '#2D1F15',
  },
  {
    id: 'frog',
    name: 'River Frog',
    tagline: 'Reed stilts · Lotus scarf',
    bodyMain: '#77A864',
    bodyAccent: '#E5EBC4',
    scarf: '#C95D7A',
    scarfStitch: '#FFF2E6',
    stiltLight: '#8CB07B',
    stiltDark: '#6A8C5B',
    hornColor: '#5B844B',
    outline: '#23381E',
  },
  {
    id: 'astro',
    name: 'Lunar Kid',
    tagline: 'Titanium stilts · Moon exclusive',
    bodyMain: '#EBF0F5',
    bodyAccent: '#8CA8BC',
    scarf: '#39B8B0',
    scarfStitch: '#FFF8DC',
    stiltLight: '#DCE6EE',
    stiltDark: '#9DB0BE',
    hornColor: '#E5B24C',
    outline: '#1B2A38',
    moonExclusive: true,
  },
];

export function getSkin(id: SkinId): SkinDef {
  return SKINS.find((s) => s.id === id) ?? SKINS[0];
}
