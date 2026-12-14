import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _c = new THREE.Color();

/** Geometrias-base compartilhadas (clonadas ao adicionar). */
export const BASE = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  cyl12: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  cyl24: new THREE.CylinderGeometry(0.5, 0.5, 1, 28),
  cone6: new THREE.ConeGeometry(0.5, 1, 6),
  ico: new THREE.IcosahedronGeometry(0.5, 1),
  ico0: new THREE.IcosahedronGeometry(0.5, 0),
  sphere: new THREE.SphereGeometry(0.5, 12, 8),
  prism: gablePrism(),
};

/** Prisma triangular (telhado de duas águas): base 1×1, altura 1, cumeeira ao longo de z. */
function gablePrism(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.5, 0); shape.lineTo(0.5, 0); shape.lineTo(0, 1); shape.lineTo(-0.5, 0);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  g.translate(0, 0, -0.5);
  return g;
}

export interface Xf {
  x?: number; y?: number; z?: number;
  sx?: number; sy?: number; sz?: number;
  rx?: number; ry?: number; rz?: number;
}

/** Acumula peças com cor por vértice e junta tudo em uma malha só. */
export class GeoBuilder {
  private parts: THREE.BufferGeometry[] = [];
  /** matriz-pai opcional (ex.: posição/rotação do lote) */
  parent: THREE.Matrix4 | null = null;

  add(base: THREE.BufferGeometry, color: THREE.ColorRepresentation, t: Xf = {}) {
    let g = base.index ? base.toNonIndexed() : base.clone();
    g.deleteAttribute('uv');
    _e.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0);
    _q.setFromEuler(_e);
    _m.compose(new THREE.Vector3(t.x ?? 0, t.y ?? 0, t.z ?? 0), _q, new THREE.Vector3(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1));
    if (this.parent) _m.premultiply(this.parent);
    g.applyMatrix4(_m);
    _c.set(color);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts.push(g);
    return this;
  }

  /** caixa com a base apoiada em y */
  box(color: THREE.ColorRepresentation, w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0) {
    return this.add(BASE.box, color, { x, y: y + h / 2, z, sx: w, sy: h, sz: d, ry });
  }

  get size() { return this.parts.length; }

  build(): THREE.BufferGeometry | null {
    if (!this.parts.length) return null;
    const g = mergeGeometries(this.parts, false);
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

export const sharedMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 });
export const glassMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.1 });

export function lotMatrix(x: number, z: number, rot: number, y = 0): THREE.Matrix4 {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), new THREE.Vector3(1, 1, 1));
}
