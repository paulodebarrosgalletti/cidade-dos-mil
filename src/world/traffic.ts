import * as THREE from 'three';
import { GeoBuilder, sharedMaterial } from './builder';
import { car } from './props';
import { PITCH } from './layout';
import { rng } from '../util/rng';

const LANE = 1.75;
const SPEED = 6.5;

interface Car { mesh: THREE.Mesh; loop: number; s: number; heading: number; speed: number; }

/** Carros decorativos dando voltas nos anéis de ruas (mão direita), parando se o jogador estiver na frente. */
export class Traffic {
  cars: Car[] = [];
  private loops: Array<{ a: number; cw: boolean; len: number }> = [];

  constructor(scene: THREE.Scene, rings: number) {
    const r = rng(2024);
    for (let k = 0; k <= rings; k++) {
      const L = PITCH / 2 + k * PITCH;
      const cw = k % 2 === 0;
      const a = cw ? L - LANE : L + LANE;
      this.loops.push({ a, cw, len: 8 * a });
      const n = 2 + k * 2;
      for (let i = 0; i < n; i++) {
        const b = new GeoBuilder();
        car(b, r, 0, 0, 0);
        const mesh = new THREE.Mesh(b.build()!, sharedMaterial);
        mesh.castShadow = true;
        scene.add(mesh);
        const c: Car = { mesh, loop: k, s: ((i + r() * 0.3) / n) * 8 * a, heading: 0, speed: SPEED };
        this.place(c, true);
        this.cars.push(c);
      }
    }
  }

  /** posição no retângulo do anel: sentido horário = topo→direita→baixo→esquerda */
  private at(loop: number, s: number): { x: number; z: number; dx: number; dz: number } {
    const { a, cw, len } = this.loops[loop];
    s = ((s % len) + len) % len;
    const side = Math.floor(s / (2 * a));
    const t = s - side * 2 * a - a;
    let p: { x: number; z: number; dx: number; dz: number };
    if (side === 0) p = { x: t, z: -a, dx: 1, dz: 0 };
    else if (side === 1) p = { x: a, z: t, dx: 0, dz: 1 };
    else if (side === 2) p = { x: -t, z: a, dx: -1, dz: 0 };
    else p = { x: -a, z: -t, dx: 0, dz: -1 };
    if (!cw) { p.x = -p.x; p.dx = -p.dx; p.dz = p.dz; }
    return p;
  }

  private place(c: Car, snap = false, dt = 0) {
    const p = this.at(c.loop, c.s);
    // curva suave: mira um ponto um pouco à frente
    const q = this.at(c.loop, c.s + 3.5);
    const want = Math.atan2(q.x - p.x, q.z - p.z);
    let d = want - c.heading;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    c.heading = snap ? want : c.heading + d * Math.min(1, dt * 5);
    c.mesh.position.set(p.x, 0, p.z);
    c.mesh.rotation.y = c.heading;
  }

  update(dt: number, player: THREE.Vector3) {
    for (const c of this.cars) {
      const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
      const rx = player.x - c.mesh.position.x, rz = player.z - c.mesh.position.z;
      const ahead = rx * fx + rz * fz;
      const side = Math.abs(rx * fz - rz * fx);
      const blocked = ahead > 0 && ahead < 7 && side < 2.2;
      const target = blocked ? 0 : SPEED;
      c.speed += (target - c.speed) * Math.min(1, dt * (blocked ? 6 : 1.5));
      c.s += c.speed * dt;
      this.place(c, false, dt);
    }
  }

  /** o jogador não atravessa carros em movimento */
  pushOut(pos: THREE.Vector3, radius: number) {
    for (const c of this.cars) {
      const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
      for (const o of [-1.1, 0, 1.1]) {
        const cx = c.mesh.position.x + fx * o, cz = c.mesh.position.z + fz * o;
        const dx = pos.x - cx, dz = pos.z - cz;
        const d = Math.hypot(dx, dz), min = 1.0 + radius;
        if (d < min && d > 1e-6) { pos.x = cx + (dx / d) * min; pos.z = cz + (dz / d) * min; }
      }
    }
  }
}
