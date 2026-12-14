import { BASE, GeoBuilder } from './builder';
import { type Rand, pick, range } from '../util/rng';

export const PAL = {
  grass: '#7fae5b', grassDark: '#6a9a4c', grassLight: '#93bd6b',
  stone: '#d9d2c3', stoneDark: '#b9b0a0', asphalt: '#4a4e57', curb: '#c8c2b4', line: '#efe6cf',
  trunk: '#7a5236', leaf: ['#5f9b4a', '#6fab52', '#4f8a43', '#7bb35a', '#86b860'],
  flower: ['#e8789a', '#f2c94c', '#f4f1ea', '#d96a5b', '#b68fd6', '#f29e6b'],
  wood: '#9a6a43', woodLight: '#b98a5c', white: '#f6f2e9', metal: '#3c4148',
};

export function tree(b: GeoBuilder, r: Rand, x: number, z: number, s = 1, y = 0) {
  const h = range(r, 1.6, 2.4) * s;
  b.add(BASE.cyl6, PAL.trunk, { x, y: y + h / 2, z, sx: 0.32 * s, sy: h, sz: 0.32 * s });
  const leaf = pick(r, PAL.leaf);
  const kind = r();
  if (kind < 0.6) {
    const c = range(r, 2.4, 3.2) * s;
    b.add(BASE.ico, leaf, { x, y: y + h + c * 0.35, z, sx: c, sy: c * 0.95, sz: c });
    b.add(BASE.ico, leaf, { x: x + 0.5 * s, y: y + h + c * 0.15, z: z + 0.3 * s, sx: c * 0.65, sy: c * 0.6, sz: c * 0.65 });
  } else {
    const c = range(r, 2.0, 2.6) * s;
    b.add(BASE.cone6, leaf, { x, y: y + h + c * 0.55, z, sx: c, sy: c * 1.5, sz: c });
    b.add(BASE.cone6, leaf, { x, y: y + h + c * 1.1, z, sx: c * 0.7, sy: c * 1.1, sz: c * 0.7 });
  }
}

export function bush(b: GeoBuilder, r: Rand, x: number, z: number, s = 1, y = 0) {
  b.add(BASE.ico0, pick(r, PAL.leaf), { x, y: y + 0.35 * s, z, sx: 0.9 * s, sy: 0.7 * s, sz: 0.9 * s, ry: r() * 3 });
}

export function flowers(b: GeoBuilder, r: Rand, x: number, z: number, w: number, d: number, y = 0, colors = PAL.flower) {
  b.box('#6b4a33', w, 0.18, d, x, y, z);
  const n = Math.max(2, Math.round(w * d * 3));
  for (let i = 0; i < n; i++) {
    const fx = x + (r() - 0.5) * (w - 0.2);
    const fz = z + (r() - 0.5) * (d - 0.2);
    b.add(BASE.cyl6, '#4f8a43', { x: fx, y: y + 0.3, z: fz, sx: 0.05, sy: 0.25, sz: 0.05 });
    b.add(BASE.ico0, pick(r, colors), { x: fx, y: y + 0.45, z: fz, sx: 0.2, sy: 0.18, sz: 0.2 });
  }
}

export function pot(b: GeoBuilder, r: Rand, x: number, z: number, y = 0, color = '#b9583a') {
  b.add(BASE.cyl12, color, { x, y: y + 0.25, z, sx: 0.5, sy: 0.5, sz: 0.5 });
  b.add(BASE.ico0, pick(r, PAL.leaf), { x, y: y + 0.65, z, sx: 0.6, sy: 0.55, sz: 0.6 });
  b.add(BASE.ico0, pick(r, PAL.flower), { x: x + 0.1, y: y + 0.85, z, sx: 0.18, sy: 0.18, sz: 0.18 });
}

export function fence(b: GeoBuilder, x0: number, z0: number, x1: number, z1: number, y = 0, color = PAL.white) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const ang = Math.atan2(x1 - x0, z1 - z0);
  const n = Math.max(2, Math.round(len / 0.5));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    b.box(color, 0.1, 0.7, 0.1, x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t);
  }
  b.add(BASE.box, color, { x: (x0 + x1) / 2, y: y + 0.55, z: (z0 + z1) / 2, sx: 0.06, sy: 0.08, sz: len, ry: ang });
  b.add(BASE.box, color, { x: (x0 + x1) / 2, y: y + 0.3, z: (z0 + z1) / 2, sx: 0.06, sy: 0.08, sz: len, ry: ang });
}

export function lamp(b: GeoBuilder, x: number, z: number, y = 0) {
  b.add(BASE.cyl6, PAL.metal, { x, y: y + 0.15, z, sx: 0.4, sy: 0.3, sz: 0.4 });
  b.add(BASE.cyl6, PAL.metal, { x, y: y + 2.1, z, sx: 0.14, sy: 4, sz: 0.14 });
  b.add(BASE.cyl6, '#fff1c9', { x, y: y + 4.25, z, sx: 0.42, sy: 0.5, sz: 0.42 });
  b.add(BASE.cone6, PAL.metal, { x, y: y + 4.65, z, sx: 0.62, sy: 0.32, sz: 0.62 });
}

export function bench(b: GeoBuilder, x: number, z: number, ry: number, y = 0) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const at = (lx: number, lz: number) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c });
  for (const lx of [-0.8, 0.8]) {
    const p = at(lx, 0);
    b.add(BASE.box, PAL.metal, { ...p, y: y + 0.22, sx: 0.08, sy: 0.44, sz: 0.5, ry });
  }
  let p = at(0, 0);
  b.add(BASE.box, PAL.woodLight, { ...p, y: y + 0.46, sx: 1.9, sy: 0.08, sz: 0.5, ry });
  p = at(0, -0.24);
  b.add(BASE.box, PAL.woodLight, { ...p, y: y + 0.75, sx: 1.9, sy: 0.35, sz: 0.06, ry });
}

const CAR_COLORS = ['#c8643c', '#1f5f66', '#e9c46a', '#f4f1ea', '#8aa9c2', '#b5484f', '#5b6b4e'];
export function car(b: GeoBuilder, r: Rand, x: number, z: number, ry: number) {
  const col = pick(r, CAR_COLORS);
  const c = Math.cos(ry), s = Math.sin(ry);
  const at = (lx: number, lz: number) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c });
  b.add(BASE.box, col, { x, z, y: 0.6, sx: 1.8, sy: 0.7, sz: 4.0, ry });
  let p = at(0, -0.2);
  b.add(BASE.box, col, { ...p, y: 1.2, sx: 1.6, sy: 0.55, sz: 2.1, ry });
  b.add(BASE.box, '#6f93a6', { ...p, y: 1.2, sx: 1.64, sy: 0.4, sz: 1.9, ry });
  for (const [lx, lz] of [[-0.85, 1.3], [0.85, 1.3], [-0.85, -1.3], [0.85, -1.3]]) {
    p = at(lx, lz);
    b.add(BASE.cyl12, '#2b2d31', { ...p, y: 0.35, sx: 0.7, sy: 0.3, sz: 0.7, rz: Math.PI / 2, ry });
  }
  p = at(0, 2.0);
  b.add(BASE.box, '#fff4d6', { ...p, y: 0.7, sx: 1.4, sy: 0.15, sz: 0.06, ry });
}
