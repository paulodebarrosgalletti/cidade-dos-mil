export type Collider =
  | { kind: 'circle'; x: number; z: number; r: number; h?: number }
  | { kind: 'box'; minX: number; minZ: number; maxX: number; maxZ: number; h?: number };

const CELL = 16;

/** Grade espacial simples para colisão em XZ (círculo do jogador contra caixas/círculos). */
export class CollisionWorld {
  private grid = new Map<string, Collider[]>();
  bounds = 200;

  add(c: Collider) {
    const [x0, z0, x1, z1] = c.kind === 'circle' ? [c.x - c.r, c.z - c.r, c.x + c.r, c.z + c.r] : [c.minX, c.minZ, c.maxX, c.maxZ];
    for (let gx = Math.floor(x0 / CELL); gx <= Math.floor(x1 / CELL); gx++)
      for (let gz = Math.floor(z0 / CELL); gz <= Math.floor(z1 / CELL); gz++) {
        const k = gx + ',' + gz;
        if (!this.grid.has(k)) this.grid.set(k, []);
        this.grid.get(k)!.push(c);
      }
  }

  near(x: number, z: number): Collider[] {
    const out: Collider[] = [];
    const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const l = this.grid.get(gx + dx + ',' + (gz + dz));
      if (l) out.push(...l);
    }
    return out;
  }

  /** empurra o círculo (x,z,r) para fora de tudo; devolve a posição resolvida */
  resolve(x: number, z: number, r: number): [number, number] {
    for (let it = 0; it < 3; it++) {
      for (const c of this.near(x, z)) {
        if (c.kind === 'circle') {
          const dx = x - c.x, dz = z - c.z;
          const d = Math.hypot(dx, dz), min = c.r + r;
          if (d < min && d > 1e-6) { x = c.x + (dx / d) * min; z = c.z + (dz / d) * min; }
        } else {
          const cx = Math.max(c.minX, Math.min(x, c.maxX));
          const cz = Math.max(c.minZ, Math.min(z, c.maxZ));
          const dx = x - cx, dz = z - cz;
          const d = Math.hypot(dx, dz);
          if (d < r) {
            if (d > 1e-6) { x = cx + (dx / d) * r; z = cz + (dz / d) * r; }
            else {
              // centro dentro da caixa: sai pelo lado mais próximo
              const opts = [[x - c.minX, -1, 0], [c.maxX - x, 1, 0], [z - c.minZ, 0, -1], [c.maxZ - z, 0, 1]].sort((a, b) => a[0] - b[0]);
              const [, sx, sz] = opts[0];
              if (sx) x = sx < 0 ? c.minX - r : c.maxX + r; else z = sz < 0 ? c.minZ - r : c.maxZ + r;
            }
          }
        }
      }
    }
    const B = this.bounds;
    return [Math.max(-B, Math.min(B, x)), Math.max(-B, Math.min(B, z))];
  }

  /** o ponto (x,y,z) está dentro de algo sólido? (usado pela câmera) */
  solidAt(x: number, y: number, z: number, pad = 0.4): boolean {
    for (const c of this.near(x, z)) {
      const h = c.h ?? 0;
      if (y > h) continue;
      if (c.kind === 'circle') { if (Math.hypot(x - c.x, z - c.z) < c.r + pad) return true; }
      else if (x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad) return true;
    }
    return false;
  }
}
