import { STICKER_HEX, StickerColor } from './cube';

/** Visual preferences only. Logical sticker identities and opposite faces never change. */
export const STYLE_IDS = ['original', 'gan356', 'meilong', 'rs3m', 'weilong', 'tornado'] as const;
export type CubeStyleId = typeof STYLE_IDS[number];

export interface CubeStyle {
  name: string;
  finish: string;
  detail: string;
  color: Readonly<Record<StickerColor, string>>;
  inner: string;
  accent: string;
  gap: number;
  outerRadius: number;
  innerRadius: number;
  edgeRadius: number;
  centerRadius: number;
  bevel: number;
  shoulder: number;
  roughness: number;
  coat: number;
}

export const STYLES: Record<CubeStyleId, CubeStyle> = {
  original: {
    name: 'IoriRubric Original', finish: 'Raised stickers', detail: 'Charcoal body and beveled stickers',
    color: STICKER_HEX, inner: '#171a22', accent: '#95b8e2',
    gap: 0.065, outerRadius: 0.095, innerRadius: 0.11, edgeRadius: 0.11, centerRadius: 0.11,
    bevel: 0.012, shoulder: 0.022, roughness: 0.24, coat: 0.55,
  },
  gan356: {
    name: 'GAN 356 M', finish: 'Frosted', detail: 'Black internals and rounded shoulders',
    color: { white: '#f6f8ff', yellow: '#ffed00', orange: '#ff7515', red: '#e32335', green: '#06b751', blue: '#0059d9' },
    inner: '#151923', accent: '#dbf14b',
    gap: 0.040, outerRadius: 0.062, innerRadius: 0.135, edgeRadius: 0.39, centerRadius: 0.345,
    bevel: 0.051, shoulder: 0.17, roughness: 0.47, coat: 0.08,
  },
  meilong: {
    name: 'MoYu MeiLong 3M V2', finish: 'Matte', detail: 'Flat faces and softly rounded edges',
    color: { white: '#fffdf8', yellow: '#ffe718', orange: '#ff9020', red: '#f54831', green: '#41c34d', blue: '#0963dc' },
    inner: '#c7c1b3', accent: '#ffb969',
    gap: 0.032, outerRadius: 0.043, innerRadius: 0.082, edgeRadius: 0.235, centerRadius: 0.26,
    bevel: 0.031, shoulder: 0.13, roughness: 0.65, coat: 0.015,
  },
  rs3m: {
    name: 'MoYu RS3 M V5', finish: 'UV gloss', detail: 'Teal internals and sculpted edges',
    color: { white: '#fafcff', yellow: '#fff000', orange: '#ff6b00', red: '#ed182b', green: '#12d136', blue: '#123ceb' },
    inner: '#048687', accent: '#59e7db',
    gap: 0.030, outerRadius: 0.042, innerRadius: 0.102, edgeRadius: 0.335, centerRadius: 0.33,
    bevel: 0.041, shoulder: 0.16, roughness: 0.235, coat: 0.78,
  },
  weilong: {
    name: 'MoYu WeiLong WRM V10', finish: 'Polished UV', detail: 'Fine seams and squared corner caps',
    color: { white: '#f8fbff', yellow: '#ffea0d', orange: '#ff790c', red: '#ed3520', green: '#40d530', blue: '#1651e1' },
    inner: '#a9b1c0', accent: '#ff9060',
    gap: 0.020, outerRadius: 0.032, innerRadius: 0.049, edgeRadius: 0.27, centerRadius: 0.315,
    bevel: 0.026, shoulder: 0.19, roughness: 0.185, coat: 0.9,
  },
  tornado: {
    name: 'QiYi X-Man Tornado V4', finish: 'Pioneer UV', detail: 'Pale internals and rounded center caps',
    color: { white: '#f7f9fd', yellow: '#ffe11a', orange: '#ff7b16', red: '#df122c', green: '#00b941', blue: '#0e54ce' },
    inner: '#d4d7df', accent: '#f35f68',
    gap: 0.026, outerRadius: 0.052, innerRadius: 0.128, edgeRadius: 0.37, centerRadius: 0.423,
    bevel: 0.05, shoulder: 0.125, roughness: 0.155, coat: 1,
  },
};

export function readCubeStyle(value: unknown): CubeStyleId {
  return STYLE_IDS.find(id => id === value) ?? 'original';
}
