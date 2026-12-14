import * as THREE from 'three';

const CONFETTI_COLS = ['#a3e635', '#f29ab3', '#f6d776', '#9cc3d5', '#f4f1ea', '#c8643c', '#c9b6e4'];
const FW_COLS = ['#ffd27a', '#a3e635', '#f29ab3', '#9cd3f0', '#fff4d6', '#f6b38a'];

/** Confetes (InstancedMesh com buffer fixo) + fogos abstratos (Points com pool fixo). */
export class Celebration {
  group = new THREE.Group();
  active = false;
  time = 0;
  duration = 7.5;
  reduced = false;
  private confetti: THREE.InstancedMesh;
  private cData: Array<{ p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3; live: boolean }> = [];
  private fw: THREE.Points;
  private fwPos: Float32Array; private fwCol: Float32Array; private fwVel: Float32Array; private fwLife: Float32Array;
  private fwBase: Float32Array;
  private readonly FW_N = 1400;
  private nextBurst = 0;
  private burstCursor = 0;
  private dummy = new THREE.Object3D();
  private lights: THREE.PointLight[] = [];
  onBurst: ((x: number) => void) | null = null;

  constructor(private origin: THREE.Vector3, private skyCenter: THREE.Vector3) {
    const N = 700;
    this.confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.26), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6 }), N);
    this.confetti.frustumCulled = false;
    for (let i = 0; i < N; i++) {
      this.cData.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), live: false });
      this.confetti.setColorAt(i, new THREE.Color(CONFETTI_COLS[i % CONFETTI_COLS.length]));
      this.confetti.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
    }
    this.group.add(this.confetti);

    const n = this.FW_N;
    this.fwPos = new Float32Array(n * 3); this.fwCol = new Float32Array(n * 3);
    this.fwVel = new Float32Array(n * 3); this.fwLife = new Float32Array(n).fill(0); this.fwBase = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.fwPos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.fwCol, 3));
    const sprite = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d')!;
      const grd = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.35, 'rgba(255,255,255,0.7)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = grd; x.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })();
    this.fw = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.5, map: sprite, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.fw.frustumCulled = false;
    this.group.add(this.fw);

    for (const [x, z, c] of [[-10, 6, '#ffcf8a'], [10, 6, '#c9f08a'], [0, -8, '#f9c0d4']] as const) {
      const l = new THREE.PointLight(c, 0, 40, 1.6);
      l.position.set(origin.x + x, 9, origin.z + z);
      this.lights.push(l);
      this.group.add(l);
    }
  }

  start() {
    this.active = true;
    this.time = 0;
    this.nextBurst = 0.6;
    // reaproveita o mesmo buffer: clicar de novo apenas reinicia
    const count = this.reduced ? 160 : this.cData.length;
    this.cData.forEach((c, i) => {
      c.live = i < count;
      const a = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 6;
      c.p.set(this.origin.x + (Math.random() - 0.5) * 1.2, this.origin.y + 1.8, this.origin.z + (Math.random() - 0.5) * 1.2);
      c.v.set(Math.cos(a) * sp * 0.6, 8 + Math.random() * 7, Math.sin(a) * sp * 0.6);
      c.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      c.w.set(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4);
    });
  }

  private burst() {
    const per = 140;
    const cx = this.skyCenter.x + (Math.random() - 0.5) * 34;
    const cy = this.skyCenter.y + Math.random() * 12;
    const cz = this.skyCenter.z + (Math.random() - 0.5) * 16;
    const col = new THREE.Color(FW_COLS[Math.floor(Math.random() * FW_COLS.length)]);
    const col2 = new THREE.Color(FW_COLS[Math.floor(Math.random() * FW_COLS.length)]);
    for (let k = 0; k < per; k++) {
      const i = this.burstCursor; this.burstCursor = (this.burstCursor + 1) % this.FW_N;
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      const sp = 9 + Math.random() * 3;
      this.fwPos.set([cx, cy, cz], i * 3);
      this.fwVel.set([s * Math.cos(th) * sp, u * sp, s * Math.sin(th) * sp], i * 3);
      const c = k % 3 ? col : col2;
      this.fwBase.set([c.r, c.g, c.b], i * 3);
      this.fwLife[i] = 1.6 + Math.random() * 0.5;
    }
    this.onBurst?.(cx - this.skyCenter.x);
  }

  update(dt: number) {
    const t = (this.time += dt);
    const on = this.active && t < this.duration;
    if (this.active && t >= this.duration + 3) this.active = false;
    // fogos
    if (on && !this.reduced && t > this.nextBurst && t < this.duration - 1) {
      this.burst();
      this.nextBurst = t + 0.55 + Math.random() * 0.5;
    }
    for (let i = 0; i < this.FW_N; i++) {
      if (this.fwLife[i] <= 0) { this.fwCol[i * 3] = this.fwCol[i * 3 + 1] = this.fwCol[i * 3 + 2] = 0; continue; }
      this.fwLife[i] -= dt;
      const j = i * 3;
      this.fwVel[j] *= 1 - 1.6 * dt; this.fwVel[j + 1] = this.fwVel[j + 1] * (1 - 1.6 * dt) - 3.2 * dt; this.fwVel[j + 2] *= 1 - 1.6 * dt;
      this.fwPos[j] += this.fwVel[j] * dt; this.fwPos[j + 1] += this.fwVel[j + 1] * dt; this.fwPos[j + 2] += this.fwVel[j + 2] * dt;
      const f = Math.min(1, Math.max(0, this.fwLife[i] / 1.2));
      this.fwCol[j] = this.fwBase[j] * f; this.fwCol[j + 1] = this.fwBase[j + 1] * f; this.fwCol[j + 2] = this.fwBase[j + 2] * f;
    }
    this.fw.geometry.attributes.position.needsUpdate = true;
    this.fw.geometry.attributes.color.needsUpdate = true;
    // confetes
    const any = this.cData.some((c) => c.live);
    if (any) {
      this.cData.forEach((c, i) => {
        if (!c.live) return;
        c.v.y -= 9.8 * dt * 0.55;
        c.v.multiplyScalar(1 - 1.4 * dt);
        if (c.v.y < -2.2) c.v.y = -2.2;
        c.p.addScaledVector(c.v, dt);
        c.p.x += Math.sin(t * 3 + i) * dt * 0.6;
        c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
        if (c.p.y < 0.26) { c.p.y = 0.26; c.v.set(0, 0, 0); c.w.set(0, 0, 0); c.r.x = -Math.PI / 2; }
        this.dummy.position.copy(c.p); this.dummy.rotation.copy(c.r);
        this.dummy.scale.setScalar(this.active || t < this.duration + 6 ? 1 : 0);
        this.dummy.updateMatrix();
        this.confetti.setMatrixAt(i, this.dummy.matrix);
      });
      this.confetti.instanceMatrix.needsUpdate = true;
      if (!this.active && t > this.duration + 3) this.cData.forEach((c) => (c.live = false));
      if (!this.cData.some((c) => c.live)) {
        for (let i = 0; i < this.cData.length; i++) this.confetti.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
        this.confetti.instanceMatrix.needsUpdate = true;
      }
    }
    // luz de celebração suave (sem estrobo)
    const env = on ? Math.min(1, t / 0.8) * Math.min(1, (this.duration - t) / 1.2) : 0;
    this.lights.forEach((l, k) => (l.intensity = Math.max(0, env) * (14 + Math.sin(t * 1.4 + k * 2) * 3)));
  }
}
