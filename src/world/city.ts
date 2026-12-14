import * as THREE from 'three';
import { BASE, GeoBuilder, lotMatrix, sharedMaterial } from './builder';
import { BLOCK, PITCH, ROAD, SECTORS, planCity, type Cell, type Lot, type SectorId } from './layout';
import { ARCHETYPE_NAMES, archetypeFor, buildEmptyLot, buildHouse, type Archetype } from './houses';
import { PAL, bench, bush, flowers, lamp, tree } from './props';
import { buildPlaza, type Plaza } from './plaza';
import { CollisionWorld } from '../player/collision';
import type { Member } from '../data/members';
import { hash32, range, rng } from '../util/rng';

export interface HouseInfo {
  member: Member;
  lot: Lot;
  sector: SectorId;
  sectorName: string;
  archetype: Archetype;
  archetypeName: string;
  /** centro da face do quadro da placa (mundo) */
  sign: THREE.Vector3;
  /** direção da frente da casa */
  front: THREE.Vector3;
  /** ponto livre na calçada em frente ao lote */
  sidewalk: THREE.Vector3;
  center: THREE.Vector3;
  roofTop: number;
}

export interface City {
  houses: HouseInfo[];
  byHouseId: Map<string, HouseInfo>;
  collision: CollisionWorld;
  plaza: Plaza;
  half: number;
  rings: number;
  chunks: THREE.Mesh[];
}

const toWorld = (lot: Lot, x: number, z: number) => {
  const c = Math.cos(lot.rot), s = Math.sin(lot.rot);
  return { x: lot.x + x * c + z * s, z: lot.z - x * s + z * c };
};

const tick = () => new Promise<void>((res) => setTimeout(res, 0));

export async function buildCity(scene: THREE.Scene, members: Member[], onProgress: (p: number, msg: string) => void): Promise<City> {
  const maxLot = members.reduce((m, x) => Math.max(m, x.lotIndex), -1);
  const plan = planCity(maxLot);
  const collision = new CollisionWorld();
  collision.bounds = plan.half - 1;
  const memberAtLot = new Map(members.map((m) => [m.lotIndex, m]));
  const chunks: THREE.Mesh[] = [];
  const houses: HouseInfo[] = [];

  const addChunk = (b: GeoBuilder, shadows = true) => {
    const g = b.build();
    if (!g) return;
    const mesh = new THREE.Mesh(g, sharedMaterial);
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    chunks.push(mesh);
  };

  // --- chão: grama externa, placa de asfalto da ilha, colinas
  const outer = new THREE.Mesh(new THREE.CircleGeometry(900, 48), new THREE.MeshStandardMaterial({ color: PAL.grass, roughness: 1 }));
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.05; outer.receiveShadow = true;
  scene.add(outer);
  const H = plan.half;
  const ground = new GeoBuilder();
  ground.box(PAL.asphalt, H * 2, 0.3, H * 2, 0, -0.3, 0);
  ground.box(PAL.curb, H * 2 + 1.2, 0.32, 0.6, 0, -0.3, -H - 0.3);
  ground.box(PAL.curb, H * 2 + 1.2, 0.32, 0.6, 0, -0.3, H + 0.3);
  ground.box(PAL.curb, 0.6, 0.32, H * 2, -H - 0.3, -0.3, 0);
  ground.box(PAL.curb, 0.6, 0.32, H * 2, H + 0.3, -0.3, 0);
  // faixas tracejadas
  const lines: number[] = [];
  for (let k = -plan.rings - 1; k <= plan.rings; k++) lines.push((k + 0.5) * PITCH);
  for (const L of lines) {
    for (let t = -H + 2; t < H - 2; t += 4) {
      const nearCross = lines.some((c) => Math.abs(t + 1 - c) < 7);
      if (nearCross) continue;
      ground.box(PAL.line, 0.16, 0.02, 2, L, 0, t + 1);
      ground.box(PAL.line, 2, 0.02, 0.16, t + 1, 0, L);
    }
  }
  // faixas de pedestre nos acessos da praça
  const half = PITCH / 2;
  for (const [x, z, alongX] of [[0, -half, true], [0, half, true], [-half, 0, false], [half, 0, false]] as const) {
    for (let i = -3; i <= 3; i++) {
      if (alongX) ground.box(PAL.line, 0.55, 0.02, ROAD - 1, x + i * 1.0, 0, z);
      else ground.box(PAL.line, ROAD - 1, 0.02, 0.55, x, 0, z + i * 1.0);
    }
  }
  addChunk(ground, false);

  const hills = new GeoBuilder();
  const hr = rng(4242);
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 2 + hr() * 0.05;
    const d = H + range(hr, 70, 220);
    const s = range(hr, 40, 110);
    hills.add(BASE.ico, [PAL.grass, PAL.grassDark, '#86b35e', '#76a556'][i % 4], { x: Math.cos(a) * d, y: -s * 0.18, z: Math.sin(a) * d, sx: s, sy: s * range(hr, 0.25, 0.45), sz: s * 0.9 });
    if (i % 3 === 0) tree(hills, hr, Math.cos(a) * (H + range(hr, 18, 50)), Math.sin(a) * (H + range(hr, 18, 50)), range(hr, 1.4, 2.0), -0.05);
  }
  addChunk(hills, false);

  // --- praça
  onProgress(0.1, 'Montando a praça');
  await tick();
  const pb = new GeoBuilder();
  pb.box(PAL.stone, BLOCK + 5, 0.15, BLOCK + 5, 0, 0, 0);
  pb.box(PAL.grassLight, BLOCK, 0.22, BLOCK, 0, 0, 0);
  const plaza = buildPlaza(pb);
  addChunk(pb);
  scene.add(plaza.group);
  plaza.colliders.forEach((c) => collision.add(c));

  // --- quadras
  const cells = plan.cells.filter((c) => !(c.i === 0 && c.j === 0));
  const lotsByCell = new Map<string, Lot[]>();
  for (const l of plan.lots) {
    const k = l.cell.i + ',' + l.cell.j;
    if (!lotsByCell.has(k)) lotsByCell.set(k, []);
    lotsByCell.get(k)!.push(l);
  }

  for (let ci = 0; ci < cells.length; ci++) {
    const cell = cells[ci];
    const b = new GeoBuilder();
    const cx = cell.i * PITCH, cz = cell.j * PITCH;
    const r = rng(hash32(`cell:${cell.i}:${cell.j}`));
    b.box(PAL.stone, BLOCK + 5, 0.15, BLOCK + 5, cx, 0, cz);
    b.box(cell.park ? PAL.grass : PAL.grassLight, BLOCK, 0.22, BLOCK, cx, 0, cz);
    // postes nas esquinas
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = cx + sx * (BLOCK / 2 + 1.4), z = cz + sz * (BLOCK / 2 + 1.4);
      lamp(b, x, z, 0.15);
      collision.add({ kind: 'circle', x, z, r: 0.3, h: 5 });
    }
    const lots = lotsByCell.get(cell.i + ',' + cell.j) ?? [];
    if (cell.park || !lots.length) buildPark(b, r, cell, collision);
    else buildBlock(b, r, cell, lots, memberAtLot, houses, collision);
    addChunk(b);
    if (ci % 3 === 2) {
      onProgress(0.15 + 0.8 * (ci / cells.length), 'Construindo as casas');
      await tick();
    }
  }
  houses.sort((a, b) => a.member.lotIndex - b.member.lotIndex);
  onProgress(0.97, 'Acendendo as luzes');
  return { houses, byHouseId: new Map(houses.map((h) => [h.member.houseId, h])), collision, plaza, half: H, rings: plan.rings, chunks };
}

function buildBlock(b: GeoBuilder, r: ReturnType<typeof rng>, cell: Cell, lots: Lot[], memberAtLot: Map<number, Member>, houses: HouseInfo[], collision: CollisionWorld) {
  const cx = cell.i * PITCH, cz = cell.j * PITCH;
  // quintal compartilhado no meio da quadra: cerca-viva e árvores
  b.box('#5f8f45', BLOCK - 2, 0.9, 0.7, cx, 0.22, cz - 8.2);
  b.box('#5f8f45', BLOCK - 2, 0.9, 0.7, cx, 0.22, cz + 8.2);
  b.box(PAL.stone, BLOCK - 6, 0.04, 1.4, cx, 0.22, cz);
  for (let i = 0; i < 5; i++) {
    const x = cx - 18 + i * 9 + range(r, -1.5, 1.5);
    const z = cz + (i % 2 ? -4 : 4) + range(r, -1, 1);
    tree(b, r, x, z, range(r, 1.0, 1.35), 0.22);
    collision.add({ kind: 'circle', x, z, r: 0.5, h: 6 });
  }
  if (cell.sector === 'parque') { bench(b, cx - 4, cz + 1.4, 0, 0.22); bench(b, cx + 6, cz - 1.4, Math.PI, 0.22); }
  flowers(b, r, cx + range(r, -10, 10), cz + 2.5, 3, 0.8, 0.22);
  collision.add({ kind: 'box', minX: cx - BLOCK / 2, maxX: cx + BLOCK / 2, minZ: cz - 8.6, maxZ: cz - 7.8, h: 1.2 });
  collision.add({ kind: 'box', minX: cx - BLOCK / 2, maxX: cx + BLOCK / 2, minZ: cz + 7.8, maxZ: cz + 8.6, h: 1.2 });

  for (const lot of lots) {
    const member = memberAtLot.get(lot.index);
    b.parent = lotMatrix(lot.x, lot.z, lot.rot);
    if (!member) { buildEmptyLot(b, hash32('vazio' + lot.index)); b.parent = null; continue; }
    const archetype = archetypeFor(cell.sector, lot.index);
    const res = buildHouse(b, archetype, cell.sector, hash32('casa' + lot.index), true);
    b.parent = null;
    for (const [x0, z0, x1, z1, h] of res.boxes) {
      const p = toWorld(lot, x0, z0), q = toWorld(lot, x1, z1);
      collision.add({ kind: 'box', minX: Math.min(p.x, q.x), maxX: Math.max(p.x, q.x), minZ: Math.min(p.z, q.z), maxZ: Math.max(p.z, q.z), h });
    }
    const sp = toWorld(lot, res.sign.x, res.sign.z);
    collision.add({ kind: 'box', minX: sp.x - 1.0, maxX: sp.x + 1.0, minZ: sp.z - 0.15, maxZ: sp.z + 0.15, h: 1.4 });
    const sw = toWorld(lot, 0, 7 + 1.3);
    houses.push({
      member, lot, sector: cell.sector, sectorName: SECTORS[cell.sector].nome,
      archetype, archetypeName: ARCHETYPE_NAMES[archetype],
      sign: new THREE.Vector3(sp.x, res.sign.y, sp.z),
      front: new THREE.Vector3(lot.fx, 0, lot.fz),
      sidewalk: new THREE.Vector3(sw.x, 0.15, sw.z),
      center: new THREE.Vector3(lot.x, 0.22, lot.z),
      roofTop: res.roofTop,
    });
  }
}

function buildPark(b: GeoBuilder, r: ReturnType<typeof rng>, cell: Cell, collision: CollisionWorld) {
  const cx = cell.i * PITCH, cz = cell.j * PITCH;
  // caminho em anel, lago, bancos e muitas árvores
  b.add(BASE.cyl24, PAL.stone, { x: cx, z: cz, y: 0.24, sx: 30, sy: 0.04, sz: 30 });
  b.add(BASE.cyl24, PAL.grass, { x: cx, z: cz, y: 0.26, sx: 26, sy: 0.04, sz: 26 });
  b.box(PAL.stone, 2.2, 0.04, BLOCK, cx, 0.22, cz);
  b.box(PAL.stone, BLOCK, 0.04, 2.2, cx, 0.22, cz);
  b.add(BASE.cyl24, '#c9c0ae', { x: cx, z: cz, y: 0.28, sx: 10.5, sy: 0.1, sz: 10.5 });
  b.add(BASE.cyl24, '#6fa7b8', { x: cx, z: cz, y: 0.32, sx: 9.4, sy: 0.06, sz: 9.4 });
  b.add(BASE.cyl12, '#e7dcc2', { x: cx, z: cz, y: 0.5, sx: 1.2, sy: 0.5, sz: 1.2 });
  collision.add({ kind: 'circle', x: cx, z: cz, r: 5.2, h: 0.6 });
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    bench(b, cx + Math.sin(a) * 9, cz + Math.cos(a) * 9, a + Math.PI, 0.22);
  }
  for (let i = 0; i < 22; i++) {
    const a = r() * Math.PI * 2, d = range(r, 16, 20.5);
    const x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d;
    if (Math.abs(x - cx) < 2 || Math.abs(z - cz) < 2) continue;
    tree(b, r, x, z, range(r, 1.0, 1.5), 0.22);
    collision.add({ kind: 'circle', x, z, r: 0.5, h: 6 });
  }
  for (let i = 0; i < 10; i++) bush(b, r, cx + range(r, -19, 19), cz + range(r, -19, 19), range(r, 0.8, 1.3), 0.22);
  for (let i = 0; i < 4; i++) flowers(b, r, cx + range(r, -12, 12), cz + (i % 2 ? 13.5 : -13.5), 3, 1, 0.22);
}
