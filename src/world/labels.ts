import * as THREE from 'three';
import type { HouseInfo } from './city';

const W = 512, H = 184;
const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('pt-BR', { granularity: 'grapheme' }) : null;
const graphemes = (s: string) => (segmenter ? [...segmenter.segment(s)].map((x) => x.segment) : [...s]);

/** Desenha o apelido como texto puro em um canvas; quebra em até 2 linhas sem cortar caracteres. */
export function drawName(ctx: CanvasRenderingContext2D, name: string, number: string, w = W, h = H) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#f4ead2';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const maxW = w * 0.9;
  const family = 'Sora, "Segoe UI", system-ui, "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
  let lines = [name];
  let size = 64;
  const fits = (ls: string[], s: number) => { ctx.font = `700 ${s}px ${family}`; return ls.every((l) => ctx.measureText(l).width <= maxW); };
  while (size > 36 && !fits(lines, size)) size -= 2;
  if (!fits(lines, size)) {
    // duas linhas: tenta quebrar no espaço mais central, senão entre grafemas
    const g = graphemes(name);
    let best = Math.ceil(g.length / 2);
    const spaces = g.map((c, i) => (c === ' ' ? i : -1)).filter((i) => i > 0);
    if (spaces.length) best = spaces.reduce((a, b) => (Math.abs(b - g.length / 2) < Math.abs(a - g.length / 2) ? b : a));
    lines = [g.slice(0, best).join('').trim(), g.slice(best).join('').trim()];
    size = 50;
    while (size > 22 && !fits(lines, size)) size -= 2;
  }
  ctx.font = `700 ${size}px ${family}`;
  ctx.fillStyle = '#3b2f26';
  const top = lines.length === 1 ? h * 0.42 : h * 0.42 - size * 0.55;
  lines.forEach((l, i) => ctx.fillText(l, w / 2, top + i * size * 1.1, maxW));
  ctx.font = `600 26px Inter, system-ui, sans-serif`;
  ctx.fillStyle = '#7a6352';
  ctx.fillText(number, w / 2, h * 0.84);
}

interface Slot { mesh: THREE.Mesh; tex: THREE.CanvasTexture; ctx: CanvasRenderingContext2D; houseId: string | null; }

export class LabelPool {
  private slots: Slot[] = [];
  private geo = new THREE.PlaneGeometry(1.74, 0.625);
  private timer = 0;
  visible = true;
  constructor(scene: THREE.Scene, private houses: HouseInfo[], size = 36) {
    for (let i = 0; i < size; i++) {
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const ctx = c.getContext('2d')!;
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const mesh = new THREE.Mesh(this.geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
      mesh.visible = false;
      scene.add(mesh);
      this.slots.push({ mesh, tex, ctx, houseId: null });
    }
  }

  update(dt: number, focus: THREE.Vector3, force = false) {
    this.timer -= dt;
    if (!force && this.timer > 0) return;
    this.timer = 0.25;
    if (!this.visible) { this.slots.forEach((s) => (s.mesh.visible = false)); return; }
    const near = this.houses
      .map((h) => ({ h, d: (h.sign.x - focus.x) ** 2 + (h.sign.z - focus.z) ** 2 }))
      .filter((x) => x.d < 48 * 48)
      .sort((a, b) => a.d - b.d)
      .slice(0, this.slots.length);
    const wanted = new Set(near.map((x) => x.h.member.houseId));
    const free = this.slots.filter((s) => !s.houseId || !wanted.has(s.houseId));
    const have = new Set(this.slots.filter((s) => s.houseId && wanted.has(s.houseId)).map((s) => s.houseId));
    for (const { h } of near) {
      if (have.has(h.member.houseId)) continue;
      const s = free.pop();
      if (!s) break;
      s.houseId = h.member.houseId;
      drawName(s.ctx, h.member.displayName, 'Casa ' + h.member.houseId.slice(5));
      s.tex.needsUpdate = true;
      s.mesh.position.copy(h.sign).addScaledVector(h.front, 0.012);
      s.mesh.rotation.set(0, h.lot.rot, 0);
    }
    for (const s of free) { s.mesh.visible = false; s.houseId = null; }
    for (const s of this.slots) if (s.houseId) s.mesh.visible = true;
  }
}
