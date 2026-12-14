import * as THREE from 'three';
import { BASE, GeoBuilder } from './builder';
import { PAL, bench, flowers, lamp, tree, bush } from './props';
import { rng } from '../util/rng';
import type { Collider } from '../player/collision';
import { CONFIG } from '../config';

const Y = 0.22;
export const GIFT_POS = new THREE.Vector3(0, Y, 1.5);
export const MONUMENT_Z = -11.5;
export const CAKE_POS = new THREE.Vector3(-9.5, Y, -3.5);

function roundRect(sh: THREE.Path, x: number, y: number, w: number, h: number, r: number, hole = false) {
  const pts: Array<[number, number]> = [];
  const seg = 8;
  const corners: Array<[number, number, number]> = [[x + w - r, y + r, -Math.PI / 2], [x + w - r, y + h - r, 0], [x + r, y + h - r, Math.PI / 2], [x + r, y + r, Math.PI]];
  for (const [cx, cy, a0] of corners) for (let i = 0; i <= seg; i++) { const a = a0 + (i / seg) * (Math.PI / 2); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  if (hole) pts.reverse();
  sh.moveTo(pts[0][0], pts[0][1]);
  for (const [px, py] of pts.slice(1)) sh.lineTo(px, py);
  sh.closePath();
}

/** "1.000" com contornos suaves, extrudado (sem fonte externa). */
function monumentDigits(): { geo: THREE.BufferGeometry; width: number } {
  const H = 4.4, W0 = 2.75, T = 0.78, gap = 0.45;
  const shapes: THREE.Shape[] = [];
  let x = 0;
  // 1
  const one = new THREE.Shape();
  one.moveTo(x + 0.95, 0); one.lineTo(x + 1.85, 0); one.lineTo(x + 1.85, H); one.lineTo(x + 1.2, H);
  one.lineTo(x + 0.15, H - 0.95); one.lineTo(x + 0.6, H - 1.5); one.lineTo(x + 0.95, H - 1.2); one.closePath();
  shapes.push(one);
  const base1 = new THREE.Shape(); roundRect(base1, x + 0.35, 0, 2.1, 0.62, 0.12); shapes.push(base1);
  x += 2.45 + gap;
  // ponto
  const dot = new THREE.Shape(); roundRect(dot, x, 0, 0.82, 0.82, 0.2); shapes.push(dot);
  x += 0.82 + gap;
  for (let k = 0; k < 3; k++) {
    const z = new THREE.Shape(); roundRect(z, x, 0, W0, H, 1.2);
    const hole = new THREE.Path(); roundRect(hole, x + T, T, W0 - 2 * T, H - 2 * T, 0.5, true); z.holes.push(hole);
    shapes.push(z);
    x += W0 + gap;
  }
  const geo = new THREE.ExtrudeGeometry(shapes, { depth: 0.9, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 2, curveSegments: 6 });
  return { geo, width: x - gap };
}

function plaqueTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 200;
  const g = c.getContext('2d')!;
  g.fillStyle = '#efe2c4'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#5b4636'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 92px Sora, system-ui, sans-serif';
  g.fillText('INSCRITOS', 512, 82);
  g.font = '600 38px Inter, system-ui, sans-serif';
  g.fillStyle = '#7a6352';
  g.fillText(CONFIG.assinatura.toUpperCase().split('').join(' '), 512, 160);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export interface Plaza {
  group: THREE.Group;
  colliders: Collider[];
  update(t: number, dt: number): void;
  openGift(): void;
  closeGift(): void;
  readonly giftOpen: boolean;
  setReducedMotion(v: boolean): void;
}

export function buildPlaza(b: GeoBuilder): Plaza {
  const r = rng(77);
  const group = new THREE.Group();
  const colliders: Collider[] = [];

  // --- piso: anéis de pedra, caminhos de acesso, medalhão central
  b.add(BASE.cyl24, PAL.stoneDark, { y: Y + 0.03, sx: 41, sy: 0.06, sz: 41 });
  b.add(BASE.cyl24, PAL.stone, { y: Y + 0.05, sx: 39.6, sy: 0.06, sz: 39.6 });
  b.add(BASE.cyl24, '#cfc6b4', { y: Y + 0.07, sx: 27, sy: 0.06, sz: 27 });
  b.add(BASE.cyl24, '#e4ddcf', { y: Y + 0.09, sx: 25.8, sy: 0.06, sz: 25.8 });
  b.add(BASE.cyl24, '#cfc6b4', { y: Y + 0.11, x: GIFT_POS.x, z: GIFT_POS.z, sx: 8, sy: 0.06, sz: 8 });
  b.add(BASE.cyl24, '#e9e3d6', { y: Y + 0.13, x: GIFT_POS.x, z: GIFT_POS.z, sx: 7.2, sy: 0.06, sz: 7.2 });
  for (const [x, z, w, d] of [[0, 20.5, 5, 3.4], [0, -20.5, 5, 3.4], [20.5, 0, 3.4, 5], [-20.5, 0, 3.4, 5]]) b.box(PAL.stone, w, 0.08, d, x, Y, z);
  // raios decorativos do piso
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    b.add(BASE.box, '#c9c0ae', { x: Math.sin(a) * 16.5, y: Y + 0.11, z: Math.cos(a) * 16.5, sx: 0.18, sy: 0.04, sz: 6.4, ry: a });
  }

  // --- canteiros nos cantos, árvores, flores
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const cx = sx * 18.6, cz = sz * 18.6;
    b.box('#5f8f45', 5.6, 0.25, 5.6, cx, Y, cz);
    tree(b, r, cx, cz, 1.25, Y + 0.25);
    colliders.push({ kind: 'circle', x: cx, z: cz, r: 1.0 });
    flowers(b, r, cx - sx * 1.6, cz - sz * 2.1, 2.2, 0.7, Y + 0.25);
    bush(b, r, cx - sx * 2.0, cz + sz * 0.6, 0.9, Y + 0.25);
  }
  // --- bancos voltados para o centro
  for (let k = 0; k < 8; k++) {
    const a = Math.PI / 8 + (k * Math.PI) / 4;
    const x = Math.sin(a) * 15.2, z = Math.cos(a) * 15.2;
    if (z < -8 && Math.abs(x) < 9) continue; // espaço do monumento
    bench(b, x, z, a + Math.PI, Y);
  }
  // --- postes ao redor
  const lampPts: THREE.Vector3[] = [];
  for (let k = 0; k < 8; k++) {
    const a = Math.PI / 8 + (k * Math.PI) / 4;
    const x = Math.sin(a) * 19.3, z = Math.cos(a) * 19.3;
    lamp(b, x, z, Y);
    lampPts.push(new THREE.Vector3(x, Y + 4.6, z));
    colliders.push({ kind: 'circle', x, z, r: 0.3 });
  }

  // --- monumento 1.000 (dourado fosco, números extrudados)
  const baseH = 1.9;
  const { geo: digitsGeo, width: digitsW } = monumentDigits();
  digitsGeo.translate(-digitsW / 2, Y + baseH, MONUMENT_Z - 0.45);
  const monument = new THREE.Mesh(digitsGeo, new THREE.MeshStandardMaterial({ color: '#d9b35c', metalness: 0.5, roughness: 0.4 }));
  monument.castShadow = true;
  group.add(monument);
  const baseW = digitsW + 2.4;
  b.box('#e7dcc2', baseW, baseH, 2.6, 0, Y, MONUMENT_Z);
  b.box('#d6b25e', baseW + 0.05, 0.1, 2.65, 0, Y + baseH - 0.25, MONUMENT_Z);
  b.box('#d3c7aa', baseW + 0.6, 0.25, 3.2, 0, Y, MONUMENT_Z);
  flowers(b, r, -baseW / 2 + 1.2, MONUMENT_Z + 2.0, 2.2, 0.6, Y);
  flowers(b, r, baseW / 2 - 1.2, MONUMENT_Z + 2.0, 2.2, 0.6, Y);
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.09), new THREE.MeshStandardMaterial({ map: plaqueTexture(), roughness: 0.9 }));
  plaque.position.set(0, Y + baseH * 0.55, MONUMENT_Z + 1.31);
  plaque.scale.setScalar(1.0);
  group.add(plaque);
  colliders.push({ kind: 'box', minX: -baseW / 2 - 0.3, minZ: MONUMENT_Z - 1.6, maxX: baseW / 2 + 0.3, maxZ: MONUMENT_Z + 1.6 });

  // --- bolo de três andares
  const { x: kx, z: kz } = CAKE_POS;
  b.add(BASE.cyl24, PAL.white, { x: kx, z: kz, y: Y + 0.15, sx: 4.6, sy: 0.3, sz: 4.6 });
  const tiers = [[4.0, 1.1, '#f6eedd'], [3.0, 0.95, '#f3e6c8'], [2.0, 0.85, '#f6eedd']] as const;
  let ty = Y + 0.3;
  for (const [d, h, c] of tiers) {
    b.add(BASE.cyl24, c, { x: kx, z: kz, y: ty + h / 2, sx: d, sy: h, sz: d });
    b.add(BASE.cyl24, '#5a3826', { x: kx, z: kz, y: ty + h - 0.08, sx: d + 0.08, sy: 0.18, sz: d + 0.08 });
    const n = Math.round(d * 5);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const len = 0.18 + ((i * 37) % 5) * 0.06;
      b.add(BASE.box, '#5a3826', { x: kx + Math.sin(a) * (d / 2 + 0.03), z: kz + Math.cos(a) * (d / 2 + 0.03), y: ty + h - 0.15 - len / 2, sx: 0.16, sy: len, sz: 0.06, ry: a });
      if (i % 2 === 0) b.add(BASE.sphere, '#a3e635', { x: kx + Math.sin(a + 0.2) * (d / 2), z: kz + Math.cos(a + 0.2) * (d / 2), y: ty + 0.18, sx: 0.2, sy: 0.2, sz: 0.2 });
    }
    ty += h;
  }
  const flameMat = new THREE.MeshBasicMaterial({ color: '#ffcf5a' });
  const flames: THREE.Mesh[] = [];
  const flameGeo = new THREE.ConeGeometry(0.09, 0.26, 8);
  const candlePts = [[0, 0], ...Array.from({ length: 6 }, (_, i) => [Math.sin((i / 6) * Math.PI * 2) * 0.62, Math.cos((i / 6) * Math.PI * 2) * 0.62])];
  candlePts.forEach(([dx, dz], i) => {
    b.add(BASE.cyl12, i % 2 ? '#9cc3d5' : '#e8789a', { x: kx + dx, z: kz + dz, y: ty + 0.25, sx: 0.12, sy: 0.5, sz: 0.12 });
    const f = new THREE.Mesh(flameGeo, flameMat);
    f.position.set(kx + dx, ty + 0.62, kz + dz);
    group.add(f);
    flames.push(f);
  });
  const candleLight = new THREE.PointLight('#ffb84d', 3, 9, 2);
  candleLight.position.set(kx, ty + 1, kz);
  group.add(candleLight);
  colliders.push({ kind: 'circle', x: kx, z: kz, r: 2.5 });

  // --- presente
  const gift = new THREE.Group();
  gift.position.copy(GIFT_POS);
  group.add(gift);
  const gb = new GeoBuilder();
  const W = 2.0, H = 1.55;
  gb.box('#1f5f66', W, H, W, 0, 0, 0);
  gb.box('#a3e635', 0.34, H + 0.01, W + 0.02, 0, 0, 0);
  gb.box('#a3e635', W + 0.02, H + 0.01, 0.34, 0, 0, 0);
  gb.box('#fff3c4', W - 0.2, 0.02, W - 0.2, 0, H - 0.05, 0);
  const giftBody = new THREE.Mesh(gb.build()!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));
  giftBody.castShadow = true;
  gift.add(giftBody);
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, H, -W / 2 - 0.06);
  gift.add(lidPivot);
  const lb = new GeoBuilder();
  lb.box('#1f5f66', W + 0.16, 0.36, W + 0.16, 0, 0, W / 2 + 0.06);
  lb.box('#a3e635', 0.36, 0.37, W + 0.18, 0, 0, W / 2 + 0.06);
  lb.box('#a3e635', W + 0.18, 0.37, 0.36, 0, 0, W / 2 + 0.06);
  for (const s of [-1, 1]) {
    lb.add(new THREE.TorusGeometry(0.34, 0.1, 8, 16), '#a3e635', { x: s * 0.36, y: 0.6, z: W / 2 + 0.06, sx: 1, sy: 0.8, sz: 1, rz: s * 0.5 });
  }
  lb.add(BASE.sphere, '#8cc52a', { x: 0, y: 0.45, z: W / 2 + 0.06, sx: 0.3, sy: 0.28, sz: 0.3 });
  const lid = new THREE.Mesh(lb.build()!, giftBody.material);
  lid.castShadow = true;
  lidPivot.add(lid);
  const glow = new THREE.PointLight('#fff1b0', 0, 10, 2);
  glow.position.set(0, H + 0.6, 0);
  gift.add(glow);
  colliders.push({ kind: 'box', minX: GIFT_POS.x - 1.3, minZ: GIFT_POS.z - 1.3, maxX: GIFT_POS.x + 1.3, maxZ: GIFT_POS.z + 1.3 });

  // --- balões
  const balloonCols = ['#f29ab3', '#9cc3d5', '#f6d776', '#b9e4a8', '#f4f1ea', '#c9b6e4', '#f6b38a'];
  const balloons: Array<{ m: THREE.Object3D; base: number; ph: number }> = [];
  const balloonGeo = new THREE.SphereGeometry(0.42, 14, 10);
  const stringGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 4);
  const stringMat = new THREE.MeshBasicMaterial({ color: '#f4f1ea' });
  const anchors = [[GIFT_POS.x + 3.4, GIFT_POS.z + 2.6], [kx - 1.2, kz + 2.8], [9.5, -3.5], [-11.8, MONUMENT_Z + 2.4], [11.8, MONUMENT_Z + 2.4]];
  anchors.forEach(([ax, az], ai) => {
    for (let i = 0; i < 4; i++) {
      const h = 2.8 + i * 0.45 + (ai % 2) * 0.4;
      const bg = new THREE.Group();
      const ball = new THREE.Mesh(balloonGeo, new THREE.MeshStandardMaterial({ color: balloonCols[(ai * 4 + i) % balloonCols.length], roughness: 0.35 }));
      ball.scale.set(1, 1.18, 1);
      const ox = Math.sin(i * 1.9) * 0.55, oz = Math.cos(i * 1.9) * 0.55;
      ball.position.set(ox, h, oz);
      ball.castShadow = true;
      const str = new THREE.Mesh(stringGeo, stringMat);
      str.scale.y = Math.hypot(h, ox, oz);
      str.position.set(ox / 2, h / 2, oz / 2);
      str.lookAt(ox, h, oz); str.rotateX(Math.PI / 2);
      bg.add(ball, str);
      bg.position.set(ax, Y, az);
      group.add(bg);
      balloons.push({ m: bg, base: 0, ph: ai * 1.3 + i });
    }
  });

  // --- bandeirinhas entre os postes
  const flagGeo = new THREE.BufferGeometry();
  flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.16, 0, 0, 0.16, 0, 0, 0, -0.36, 0], 3));
  flagGeo.computeVertexNormals();
  const flagCols = ['#c8643c', '#e9c46a', '#a3e635', '#9cc3d5', '#f29ab3', '#f4f1ea', '#1f5f66'];
  const perSpan = 11;
  const flags = new THREE.InstancedMesh(flagGeo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), lampPts.length * perSpan);
  const flagData: Array<{ p: THREE.Vector3; yaw: number }> = [];
  const ropePts: THREE.Vector3[] = [];
  for (let k = 0; k < lampPts.length; k++) {
    const a = lampPts[k], c = lampPts[(k + 1) % lampPts.length];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const p = a.clone().lerp(c, t); p.y -= Math.sin(t * Math.PI) * 0.55;
      ropePts.push(p);
    }
    for (let i = 1; i <= perSpan; i++) {
      const t = i / (perSpan + 1);
      const p = a.clone().lerp(c, t); p.y -= Math.sin(t * Math.PI) * 0.55;
      flagData.push({ p, yaw: Math.atan2(c.x - a.x, c.z - a.z) - Math.PI / 2 });
      flags.setColorAt(flagData.length - 1, new THREE.Color(flagCols[(k * perSpan + i) % flagCols.length]));
    }
  }
  const rope = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ropePts.flatMap((p, i) => (i % 21 === 20 ? [] : [p, ropePts[i + 1]]))), new THREE.LineBasicMaterial({ color: '#f4f1ea' }));
  group.add(rope, flags);
  const dummy = new THREE.Object3D();

  let giftOpen = false;
  let openT = 0; // 0 fechado → 1 aberto
  let reduced = false;

  return {
    group, colliders,
    get giftOpen() { return giftOpen; },
    openGift() { giftOpen = true; },
    closeGift() { giftOpen = false; },
    setReducedMotion(vv: boolean) { reduced = vv; },
    update(t: number, dt: number) {
      for (const [i, f] of flames.entries()) {
        const s = 1 + Math.sin(t * 13 + i * 2.1) * 0.12 + Math.sin(t * 7.3 + i) * 0.08;
        f.scale.set(1, s, 1);
      }
      candleLight.intensity = 2.6 + Math.sin(t * 9) * 0.3;
      for (const bl of balloons) {
        bl.m.position.y = Y + (reduced ? 0 : Math.sin(t * 1.1 + bl.ph) * 0.12);
        bl.m.rotation.z = reduced ? 0 : Math.sin(t * 0.8 + bl.ph) * 0.05;
      }
      flagData.forEach((f, i) => {
        dummy.position.copy(f.p);
        dummy.rotation.set(reduced ? 0 : Math.sin(t * 2.2 + i * 0.7) * 0.25, f.yaw, 0);
        dummy.updateMatrix();
        flags.setMatrixAt(i, dummy.matrix);
      });
      flags.instanceMatrix.needsUpdate = true;
      const target = giftOpen ? 1 : 0;
      openT += Math.sign(target - openT) * Math.min(Math.abs(target - openT), dt / (giftOpen ? 1.1 : 0.6));
      const e = openT < 0.5 ? 4 * openT ** 3 : 1 - (-2 * openT + 2) ** 3 / 2;
      lidPivot.rotation.x = -e * 1.95;
      lidPivot.position.y = H + Math.sin(e * Math.PI) * 0.35;
      glow.intensity = e * 6;
    },
  };
}
