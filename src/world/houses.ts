import { BASE, GeoBuilder } from './builder';
import { PAL, bush, fence, flowers, pot, tree } from './props';
import { type Rand, pick, range, rng, hash32 } from '../util/rng';
import type { SectorId } from './layout';

/** Casa construída no referencial do lote: centro do lote na origem, frente para +z,
 *  borda frontal do lote em z = +7. */
export interface HouseResult {
  /** caixas de colisão no referencial do lote: [minX, minZ, maxX, maxZ, altura] */
  boxes: Array<[number, number, number, number, number]>;
  /** posição da placa (centro da face frontal do quadro) */
  sign: { x: number; y: number; z: number };
  roofTop: number;
}

export const ARCHETYPES = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
export type Archetype = (typeof ARCHETYPES)[number];
export const ARCHETYPE_NAMES: Record<Archetype, string> = {
  A: 'Casa Aurora', B: 'Casa Pixel', C: 'Casa Jardim', D: 'Casa Sol', E: 'Casa Horizonte', F: 'Casa Nuvem',
};

const SECTOR_WEIGHTS: Record<SectorId, Archetype[]> = {
  aurora: ['A', 'A', 'F', 'C', 'D', 'B'],
  pixel: ['B', 'B', 'D', 'F', 'A', 'C'],
  horizonte: ['E', 'E', 'C', 'A', 'D', 'F'],
  parque: ['C', 'C', 'A', 'E', 'B', 'D'],
};

export function archetypeFor(sector: SectorId, lotIndex: number): Archetype {
  return pick(rng(hash32('arq' + lotIndex)), SECTOR_WEIGHTS[sector]);
}

const FRONT = 7;
const SETBACK = 3.4;
const Y0 = 0.22;
const FRAME = '#f7f3ea';
const GLASS = '#5f879b';

function windowFront(b: GeoBuilder, x: number, y: number, zFace: number, w: number, h: number, frame = FRAME, shutters?: string) {
  b.box(frame, w + 0.24, h + 0.24, 0.12, x, y - 0.12, zFace + 0.03);
  b.box(GLASS, w, h, 0.1, x, y, zFace + 0.06);
  b.box(frame, 0.08, h, 0.12, x, y, zFace + 0.07);
  b.box(frame, w, 0.08, 0.12, x, y + h / 2 - 0.04, zFace + 0.07);
  b.box(frame, w + 0.4, 0.1, 0.24, x, y - 0.18, zFace + 0.1); // peitoril
  if (shutters) {
    b.box(shutters, w * 0.5, h + 0.1, 0.08, x - w * 0.78, y - 0.05, zFace + 0.06);
    b.box(shutters, w * 0.5, h + 0.1, 0.08, x + w * 0.78, y - 0.05, zFace + 0.06);
  }
}

function windowSide(b: GeoBuilder, xFace: number, y: number, z: number, w: number, h: number, dir: 1 | -1) {
  b.box(FRAME, 0.12, h + 0.24, w + 0.24, xFace + 0.03 * dir, y - 0.12, z);
  b.box(GLASS, 0.1, h, w, xFace + 0.06 * dir, y, z);
}

function door(b: GeoBuilder, x: number, zFace: number, color: string, w = 1.0, h = 2.1) {
  b.box(FRAME, w + 0.3, h + 0.15, 0.12, x, Y0 + 0.2, zFace + 0.03);
  b.box(color, w, h, 0.12, x, Y0 + 0.2, zFace + 0.06);
  b.add(BASE.sphere, '#d9b45a', { x: x + w * 0.32, y: Y0 + 0.2 + h * 0.48, z: zFace + 0.16, sx: 0.09, sy: 0.09, sz: 0.09 });
  b.box(PAL.stoneDark, w + 0.9, 0.2, 0.9, x, Y0, zFace + 0.45); // soleira / degrau
}

/** telhado de duas águas com beiral (cumeeira ao longo de x) */
function gable(b: GeoBuilder, color: string, w: number, d: number, h: number, y: number, cz: number, ov = 0.45) {
  b.add(BASE.prism, color, { x: 0, y, z: cz, sx: d + ov * 2, sy: h, sz: w + ov * 2, ry: Math.PI / 2 });
  b.box(FRAME, w + ov * 2 + 0.05, 0.12, d + ov * 2 + 0.05, 0, y - 0.12, cz); // beiral
}

function commonYard(b: GeoBuilder, r: Rand, archetype: Archetype, sector: SectorId) {
  // caminho da porta até a calçada
  if (archetype === 'E') {
    for (let z = FRONT - SETBACK + 0.6; z < FRONT - 0.2; z += 0.7) b.box(PAL.stone, 0.75, 0.06, 0.55, (r() - 0.5) * 0.3, Y0, z, r() * 0.4);
  } else {
    b.box(PAL.stone, 1.3, 0.05, SETBACK, 0, Y0, FRONT - SETBACK / 2);
  }
  // árvore no fundo do lote
  if (sector === 'parque' || r() < 0.55) tree(b, r, range(r, -3.5, 3.5), -5.2, range(r, 0.8, 1.1), Y0);
  if (sector === 'parque') bush(b, r, -4.3, 5.8, 1, Y0);
  bush(b, r, 4.4, -4.8, range(r, 0.8, 1.2), Y0);
}

function sign(b: GeoBuilder, x: number, z: number) {
  b.box(PAL.wood, 0.12, 1.0, 0.12, x - 0.7, Y0, z);
  b.box(PAL.wood, 0.12, 1.0, 0.12, x + 0.7, Y0, z);
  b.box(PAL.wood, 1.86, 0.74, 0.1, x, Y0 + 0.78, z - 0.02);
  b.box('#f4ead2', 1.74, 0.62, 0.06, x, Y0 + 0.84, z + 0.04);
  return { x, y: Y0 + 1.15, z: z + 0.075 };
}

export function buildHouse(b: GeoBuilder, archetype: Archetype, sector: SectorId, seed: number, hasOwner: boolean): HouseResult {
  const r = rng(seed);
  const zf = FRONT - SETBACK; // face frontal
  const boxes: HouseResult['boxes'] = [];
  let roofTop = 5;

  // jardim da frente e canteiros variam por casa
  const flowerColors = sector === 'aurora' ? ['#f4f1ea', '#f2c94c', '#e8789a'] : sector === 'pixel' ? ['#f2c94c', '#9cc3d5', '#f29e6b'] : PAL.flower;

  switch (archetype) {
    case 'A': { // Aurora: creme, duas águas terracota, 2 janelas, porta petróleo, 2 vasos
      const w = range(r, 6.6, 7.4), d = 7, h = 3.0;
      const wall = pick(r, ['#efe2c4', '#f2e7cf', '#ecdcbc']);
      b.box(PAL.stoneDark, w + 0.3, 0.3, d + 0.3, 0, Y0, zf - d / 2);
      b.box(wall, w, h, d, 0, Y0 + 0.3, zf - d / 2);
      gable(b, pick(r, ['#b9583a', '#c8643c', '#a94e33']), w, d, 2.2, Y0 + 0.3 + h, zf - d / 2);
      windowFront(b, -w / 4 - 0.3, Y0 + 2.0, zf, 1.1, 1.1);
      windowFront(b, w / 4 + 0.3, Y0 + 2.0, zf, 1.1, 1.1);
      door(b, 0, zf, pick(r, ['#1f5f66', '#24676d', '#2a5a5f']));
      pot(b, r, -1.2, zf + 0.6, Y0); pot(b, r, 1.2, zf + 0.6, Y0);
      windowSide(b, w / 2, Y0 + 2, zf - d / 2, 1.2, 1, 1);
      flowers(b, r, -2.6, zf + 1.6, 2.2, 0.8, Y0, flowerColors);
      boxes.push([-w / 2, zf - d, w / 2, zf, 5.5]);
      roofTop = Y0 + 0.3 + h + 2.2;
      break;
    }
    case 'B': { // Pixel: azul suave, telhado cinza inclinado, varanda c/ pilares, floreiras amarelas
      const w = 7, d = 6.6, h = 3.1;
      const wall = pick(r, ['#9cc3d5', '#a9cbe0', '#8fb8cf', '#c98b86']);
      b.box(PAL.stoneDark, w + 0.3, 0.3, d + 0.3, 0, Y0, zf - d / 2 - 0.8);
      b.box(wall, w, h, d, 0, Y0 + 0.3, zf - d / 2 - 0.8);
      // telhado de uma água, inclinado
      const roof = pick(r, ['#8b94a3', '#7f8896', '#9aa2ae']);
      b.add(BASE.box, roof, { x: 0, y: Y0 + 0.3 + h + 0.7, z: zf - d / 2 - 0.6, sx: w + 0.9, sy: 0.22, sz: d + 1.6, rx: -0.2 });
      b.box(FRAME, w, 0.5, 0.2, 0, Y0 + 0.3 + h, zf - 0.8 + 0.05);
      // varanda
      b.box(PAL.woodLight, w - 0.6, 0.2, 1.6, 0, Y0 + 0.1, zf - 0.05);
      for (const px of [-w / 2 + 0.5, w / 2 - 0.5]) b.box(FRAME, 0.22, 2.9, 0.22, px, Y0 + 0.3, zf + 0.55);
      b.box(roof, w + 0.2, 0.15, 1.9, 0, Y0 + 3.2, zf - 0.1);
      door(b, -1.2, zf - 0.8, pick(r, ['#f4f1ea', '#1f5f66', '#e9c46a']));
      windowFront(b, 1.6, Y0 + 1.9, zf - 0.8, 1.6, 1.1);
      b.box('#c9a24a', 1.8, 0.3, 0.35, 1.6, Y0 + 1.0, zf - 0.6);
      flowers(b, r, 1.6, zf - 0.6, 1.7, 0.3, Y0 + 1.25, ['#f2c94c', '#f6d776']);
      windowSide(b, -w / 2, Y0 + 2, zf - d / 2 - 0.8, 1.4, 1.1, -1);
      boxes.push([-w / 2, zf - d - 0.8, w / 2, zf + 0.7, 5]);
      roofTop = Y0 + 0.3 + h + 1.3;
      break;
    }
    case 'C': { // Jardim: verde-sálvia, telhado bege/marrom, porta madeira, cerca baixa, canteiro
      const w = range(r, 6.4, 7), d = 6.6, h = 2.9;
      const wall = pick(r, ['#a9bfa0', '#b4c8a8', '#9fb596']);
      b.box(PAL.stoneDark, w + 0.3, 0.3, d + 0.3, 0, Y0, zf - d / 2);
      b.box(wall, w, h, d, 0, Y0 + 0.3, zf - d / 2);
      gable(b, pick(r, ['#c9a77c', '#7a5236', '#b38d63']), w, d, 2.4, Y0 + 0.3 + h, zf - d / 2);
      door(b, -1.3, zf, PAL.wood);
      windowFront(b, 1.5, Y0 + 1.9, zf, 1.4, 1.1, FRAME);
      windowSide(b, w / 2, Y0 + 1.9, zf - d / 2, 1.2, 1, 1);
      fence(b, -5.3, FRONT - 0.35, -0.8, FRONT - 0.35, Y0);
      fence(b, 0.8, FRONT - 0.35, 1.4, FRONT - 0.35, Y0);
      flowers(b, r, -3, FRONT - 1.2, 3.8, 1.2, Y0, flowerColors);
      flowers(b, r, 3.5, zf + 0.5, 2.6, 0.8, Y0, flowerColors);
      boxes.push([-w / 2, zf - d, w / 2, zf, 5.5]);
      roofTop = Y0 + 0.3 + h + 2.4;
      break;
    }
    case 'D': { // Sol: amarelo quente, telhado vermelho, janela dupla c/ venezianas, toldo, flores rosas
      const w = 7.2, d = 7, h = 3.1;
      const wall = pick(r, ['#e9c46a', '#efcd7a', '#e5bb58']);
      b.box(PAL.stoneDark, w + 0.3, 0.3, d + 0.3, 0, Y0, zf - d / 2);
      b.box(wall, w, h, d, 0, Y0 + 0.3, zf - d / 2);
      gable(b, pick(r, ['#a8432f', '#b5484f', '#9c3b2b']), w, d, 2.1, Y0 + 0.3 + h, zf - d / 2);
      const shut = pick(r, ['#1f5f66', '#3f7a5a', '#f4f1ea']);
      windowFront(b, 1.8, Y0 + 1.9, zf, 1.6, 1.2, FRAME, shut);
      door(b, -1.6, zf, pick(r, ['#c8643c', '#1f5f66', PAL.wood]));
      // toldo listrado
      for (let i = 0; i < 5; i++) b.add(BASE.box, i % 2 ? '#f4f1ea' : '#c8643c', { x: 1.8 - 0.8 + i * 0.4, y: Y0 + 2.85, z: zf + 0.35, sx: 0.4, sy: 0.06, sz: 0.8, rx: 0.45 });
      flowers(b, r, 1.8, zf + 1.0, 2.6, 0.7, Y0, ['#e8789a', '#f29ab3', '#d9668a']);
      flowers(b, r, -3.2, FRONT - 1.0, 1.6, 1.2, Y0, ['#e8789a', '#f29ab3']);
      windowSide(b, -w / 2, Y0 + 1.9, zf - d / 2, 1.2, 1, -1);
      boxes.push([-w / 2, zf - d, w / 2, zf, 5.5]);
      roofTop = Y0 + 0.3 + h + 2.1;
      break;
    }
    case 'E': { // Horizonte: tijolos, duas águas, janela maior, porta escura, caminho de pedra
      const w = 7.2, d = 7.2, h = 3.1;
      const brick = pick(r, ['#a85a3f', '#b0643f', '#9a5038']);
      b.box(PAL.stoneDark, w + 0.3, 0.3, d + 0.3, 0, Y0, zf - d / 2);
      b.box(brick, w, h, d, 0, Y0 + 0.3, zf - d / 2);
      // fiadas de tijolo estilizadas
      for (let y = Y0 + 0.7; y < Y0 + h; y += 0.42) b.box('#8e4a34', w + 0.04, 0.05, d + 0.04, 0, y, zf - d / 2);
      gable(b, pick(r, ['#4b3a2f', '#5b4636', '#6b4f3a']), w, d, 2.3, Y0 + 0.3 + h, zf - d / 2);
      windowFront(b, 1.5, Y0 + 1.95, zf, 2.4, 1.4, '#efe2c4');
      door(b, -2.0, zf, '#3a2c25');
      windowSide(b, w / 2, Y0 + 1.9, zf - d / 2, 1.2, 1, 1);
      pot(b, r, -3.0, zf + 0.7, Y0, '#8e4a34');
      boxes.push([-w / 2, zf - d, w / 2, zf, 5.6]);
      roofTop = Y0 + 0.3 + h + 2.3;
      break;
    }
    case 'F': { // Nuvem: dois volumes, branco + madeira, telhado plano, janela panorâmica
      const wall = pick(r, ['#f4f1ea', '#eef0ee', '#f6efe4']);
      const w1 = 4.6, d1 = 7, h1 = 3.4; // volume principal
      const w2 = 2.8, d2 = 5.2, h2 = 2.6; // volume menor
      b.box(PAL.stoneDark, 7.6, 0.25, d1 + 0.3, 0, Y0, zf - d1 / 2);
      b.box(wall, w1, h1, d1, -1.3, Y0 + 0.25, zf - d1 / 2);
      b.box(PAL.wood, w2, h2, d2, w1 / 2 - 1.3 + w2 / 2, Y0 + 0.25, zf - d2 / 2 - 0.6);
      // ripas de madeira
      for (let x = -0.15; x < w2; x += 0.35) b.box('#7d5434', 0.06, h2, 0.05, w1 / 2 - 1.3 + x + 0.1, Y0 + 0.25, zf - 0.6 + 0.02);
      b.box('#e6e2da', w1 + 0.5, 0.25, d1 + 0.5, -1.3, Y0 + 0.25 + h1, zf - d1 / 2);
      b.box('#e6e2da', w2 + 0.4, 0.2, d2 + 0.4, w1 / 2 - 1.3 + w2 / 2, Y0 + 0.25 + h2, zf - d2 / 2 - 0.6);
      b.box('#3c4148', 2.2, 0.06, 2, -1.8, Y0 + 0.5 + h1, zf - d1 / 2 - 0.5); // pequena cobertura técnica
      b.box(PAL.woodLight, 1.6, 0.6, 1.4, -1.8, Y0 + 0.5 + h1, zf - d1 / 2 - 0.5);
      // janela panorâmica (vidro opaco)
      b.box('#3c4148', 3.2, 1.5, 0.1, -1.6, Y0 + 1.25, zf + 0.03);
      b.box('#7d9aa8', 3.0, 1.3, 0.1, -1.6, Y0 + 1.35, zf + 0.06);
      door(b, 2.3, zf - 0.6, '#3c4148', 0.95);
      // jardim minimalista: cascalho + 3 arbustos
      b.box('#d8d4cb', 3.6, 0.05, 1.4, -1.6, Y0, zf + 1.4);
      bush(b, r, -2.8, zf + 1.4, 0.7, Y0); bush(b, r, -1.6, zf + 1.4, 0.55, Y0); bush(b, r, -0.4, zf + 1.4, 0.7, Y0);
      boxes.push([-3.6, zf - d1, 3.0, zf, 4.2]);
      roofTop = Y0 + 0.5 + h1 + 0.6;
      break;
    }
  }
  commonYard(b, r, archetype, sector);
  const s = hasOwner ? sign(b, 2.9, FRONT - 0.9) : { x: 2.9, y: Y0 + 1.15, z: FRONT - 0.9 };
  return { boxes, sign: s, roofTop };
}

/** Lote ainda sem morador: jardim com árvore e canteiro (sem placa, sem nome). */
export function buildEmptyLot(b: GeoBuilder, seed: number) {
  const r = rng(seed);
  tree(b, r, range(r, -2, 2), range(r, -2, 1), range(r, 0.9, 1.2), Y0);
  bush(b, r, range(r, -4, -2), range(r, 3, 5), 1, Y0);
  bush(b, r, range(r, 2, 4), range(r, 2, 5), 0.8, Y0);
  if (r() < 0.5) flowers(b, r, range(r, -2, 2), 4.8, 2.4, 0.8, Y0);
}
