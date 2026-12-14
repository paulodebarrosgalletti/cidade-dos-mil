import { hash32 } from '../util/rng';

/** 1 unidade = 1 m. A cidade é uma grade de quadras 44×44 m separadas por ruas de 12 m
 *  (7 m de pista + 2,5 m de calçada de cada lado). A quadra central (0,0) é a praça.
 *  Cada quadra residencial tem 8 lotes de 11×14 m: 4 voltados ao norte, 4 ao sul,
 *  com um quintal verde compartilhado no meio. */
export const BLOCK = 44;
export const STREET = 12;
export const PITCH = BLOCK + STREET; // 56
export const ROAD = 7;
export const LOT_W = 11;
export const LOT_D = 14;
export const LOTS_PER_CELL = 8;

export type SectorId = 'aurora' | 'pixel' | 'horizonte' | 'parque';
export const SECTORS: Record<SectorId, { nome: string; direcao: string }> = {
  aurora: { nome: 'Jardim Aurora', direcao: 'norte' },
  pixel: { nome: 'Vila Pixel', direcao: 'leste' },
  horizonte: { nome: 'Bairro Horizonte', direcao: 'sul' },
  parque: { nome: 'Parque do Laboratório', direcao: 'oeste' },
};

export interface Cell { i: number; j: number; ring: number; sector: SectorId; park: boolean; }
export interface Lot {
  index: number;
  cell: Cell;
  /** centro do lote */
  x: number; z: number;
  /** rotação Y: a frente da casa (+z local) aponta para a rua */
  rot: number;
  /** direção da frente no mundo */
  fx: number; fz: number;
}

export function sectorOf(i: number, j: number): SectorId {
  // norte = -z
  if (Math.abs(j) >= Math.abs(i)) return j < 0 ? 'aurora' : 'horizonte';
  return i > 0 ? 'pixel' : 'parque';
}

export function isPark(i: number, j: number): boolean {
  if (i === 0 && j === 0) return false;
  if (sectorOf(i, j) !== 'parque') return false;
  if (i === -1 && j === 0) return true;
  return hash32(`park:${i}:${j}`) % 4 === 0;
}

/** Células de um anel em ordem fixa (sentido horário a partir do norte). */
export function ringCells(r: number): Array<[number, number]> {
  if (r === 0) return [[0, 0]];
  const out: Array<[number, number]> = [];
  for (let i = 0; i < r; i++) out.push([i, -r]);
  for (let j = -r; j < r; j++) out.push([r, j]);
  for (let i = r; i > -r; i--) out.push([i, r]);
  for (let j = r; j > -r; j--) out.push([-r, j]);
  for (let i = -r; i < 0; i++) out.push([i, -r]);
  return out;
}

export function cellCenter(c: { i: number; j: number }) { return { x: c.i * PITCH, z: c.j * PITCH }; }

/** Posição do lote k dentro de uma quadra (0..3 lado norte, 4..7 lado sul). */
export function lotInCell(cell: Cell, k: number, index: number): Lot {
  const { x: cx, z: cz } = cellCenter(cell);
  const col = k % 4;
  const north = k < 4;
  const x = cx + (col - 1.5) * LOT_W;
  const z = north ? cz - BLOCK / 2 + LOT_D / 2 : cz + BLOCK / 2 - LOT_D / 2;
  const rot = north ? Math.PI : 0;
  return { index, cell, x, z, rot, fx: 0, fz: north ? -1 : 1 };
}

const lotCache: Lot[] = [];
const cellsByRing: Cell[][] = [];

function cellsOfRing(r: number): Cell[] {
  if (!cellsByRing[r]) {
    cellsByRing[r] = ringCells(r).map(([i, j]) => ({ i, j, ring: r, sector: sectorOf(i, j), park: isPark(i, j) }));
  }
  return cellsByRing[r];
}

let builtRing = 0;
/** lotIndex → lote. Determinístico e estável: novos índices nunca movem os antigos. */
export function lotAt(index: number): Lot {
  while (lotCache.length <= index) {
    builtRing++;
    for (const cell of cellsOfRing(builtRing)) {
      if (cell.park) continue;
      for (let k = 0; k < LOTS_PER_CELL; k++) lotCache.push(lotInCell(cell, k, lotCache.length));
    }
  }
  return lotCache[index];
}

export interface CityPlan { rings: number; cells: Cell[]; lots: Lot[]; half: number; }

/** Gera só os anéis necessários para os lotes usados. */
export function planCity(maxLotIndex: number): CityPlan {
  const used = Math.max(0, maxLotIndex + 1);
  const rings = used === 0 ? 1 : lotAt(used - 1).cell.ring;
  const cells: Cell[] = [];
  for (let r = 0; r <= rings; r++) cells.push(...cellsOfRing(r).map((c) => ({ ...c, park: r === 0 ? false : c.park })));
  const lots: Lot[] = [];
  for (let k = 0; ; k++) {
    const l = lotAt(k);
    if (l.cell.ring > rings) break;
    lots.push(l);
  }
  return { rings, cells, lots, half: (rings + 0.5) * PITCH + 4 };
}

/** Altura do chão: pista 0, calçada 0,15, quadra 0,22. */
export function groundHeight(x: number, z: number): number {
  const lx = Math.abs(x - Math.round(x / PITCH) * PITCH);
  const lz = Math.abs(z - Math.round(z / PITCH) * PITCH);
  const m = Math.max(lx, lz);
  if (m <= BLOCK / 2) return 0.22;
  if (lx <= BLOCK / 2 + 2.5 && lz <= BLOCK / 2 + 2.5) return 0.15;
  return 0;
}
