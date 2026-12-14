import * as THREE from 'three';

export const OUTFIT_OPTIONS = {
  chapeu: [
    { id: 'bone', nome: 'Boné' },
    { id: 'gorro', nome: 'Gorro' },
    { id: 'cartola', nome: 'Cartola' },
    { id: 'palha', nome: 'Chapéu de palha' },
    { id: 'festa', nome: 'Chapéu de festa' },
    { id: 'nenhum', nome: 'Sem chapéu' },
  ],
  olhos: [
    { id: 'normal', nome: 'Normal' },
    { id: 'feliz', nome: 'Feliz' },
    { id: 'grandes', nome: 'Grandes' },
    { id: 'oculos', nome: 'Óculos' },
    { id: 'escuros', nome: 'Óculos escuros' },
  ],
  boca: [
    { id: 'sorriso', nome: 'Sorriso' },
    { id: 'aberta', nome: 'Rindo' },
    { id: 'reta', nome: 'Sério' },
    { id: 'o', nome: 'Surpreso' },
    { id: 'bigode', nome: 'Bigode' },
  ],
  perna: [
    { id: 'calca', nome: 'Calça' },
    { id: 'shorts', nome: 'Shorts' },
    { id: 'saia', nome: 'Saia' },
  ],
  corpo: [
    { id: 'homem', nome: 'Homem' },
    { id: 'mulher', nome: 'Mulher' },
  ],
  estiloCabelo: [
    { id: 'curto', nome: 'Curto' },
    { id: 'longo', nome: 'Longo' },
    { id: 'rabo', nome: 'Rabo de cavalo' },
    { id: 'coque', nome: 'Coque' },
    { id: 'black', nome: 'Black power' },
    { id: 'careca', nome: 'Careca' },
  ],
  cores: {
    chapeu: ['#1f5f66', '#a3e635', '#c8643c', '#2f3a4a', '#e9c46a', '#f29ab3', '#f4f1ea', '#7a5236'],
    camisa: ['#3f8f5a', '#a3e635', '#1f5f66', '#c8643c', '#9cc3d5', '#e9c46a', '#f4f1ea', '#2f3a4a', '#b5484f', '#c9b6e4'],
    perna: ['#2f3a4a', '#4a6fa5', '#7a5236', '#c9a77c', '#3c4148', '#1f5f66', '#b5484f', '#f4f1ea'],
    tenis: ['#f4f1ea', '#2b2d31', '#c8643c', '#a3e635', '#4a6fa5', '#f29ab3'],
    pele: ['#f1c9a5', '#e0ac84', '#c68b5e', '#9a6440', '#6b4430'],
    cabelo: ['#3b2a20', '#1d1a18', '#8a5a2b', '#d9b35c', '#b5484f', '#9aa2ae'],
  },
} as const;

export interface Outfit {
  corpo: string; estiloCabelo: string;
  chapeu: string; corChapeu: string;
  camisa: string; listra: boolean;
  olhos: string; boca: string;
  perna: string; corPerna: string;
  tenis: string; pele: string; cabelo: string;
}

export const DEFAULT_OUTFIT: Outfit = {
  corpo: 'homem', estiloCabelo: 'curto',
  chapeu: 'bone', corChapeu: '#1f5f66', camisa: '#3f8f5a', listra: true,
  olhos: 'normal', boca: 'sorriso', perna: 'calca', corPerna: '#2f3a4a',
  tenis: '#f4f1ea', pele: '#e0ac84', cabelo: '#3b2a20',
};

const mats = new Map<string, THREE.MeshStandardMaterial>();
const mat = (c: string) => {
  if (!mats.has(c)) mats.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
  return mats.get(c)!;
};
function box(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}
function cyl(rt: number, rb: number, h: number, color: string, x = 0, y = 0, z = 0, seg = 8) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** Avatar original low-poly, customizável, com caminhada/corrida/idle procedurais. */
export class Avatar {
  root = new THREE.Group();
  outfit: Outfit = { ...DEFAULT_OUTFIT };
  private body = new THREE.Group();
  private legL = new THREE.Group(); private legR = new THREE.Group();
  private armL = new THREE.Group(); private armR = new THREE.Group();
  private head = new THREE.Group();
  private hip = new THREE.Group();
  private phase = 0;
  private waveT = 0;

  constructor(outfit?: Partial<Outfit>) {
    this.root.add(this.body);
    this.hip.position.y = 0.82;
    this.body.add(this.hip);
    this.legL.position.set(-0.13, 0, 0); this.legR.position.set(0.13, 0, 0);
    this.head.position.y = 0.66;
    this.hip.add(this.legL, this.legR, this.armL, this.armR, this.head);
    // sombra de contato
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grd.addColorStop(0, 'rgba(0,0,0,0.38)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02;
    this.root.add(blob);
    this.setOutfit({ ...DEFAULT_OUTFIT, ...outfit });
  }

  /** remonta as peças com a roupa nova */
  setOutfit(o: Outfit) {
    this.outfit = { ...o };
    const clear = (grp: THREE.Group) => { for (const ch of [...grp.children]) { grp.remove(ch); (ch as THREE.Mesh).geometry?.dispose(); } };
    [this.legL, this.legR, this.armL, this.armR, this.head].forEach(clear);
    for (const ch of [...this.hip.children]) if (![this.legL, this.legR, this.armL, this.armR, this.head].includes(ch as THREE.Group)) { this.hip.remove(ch); (ch as THREE.Mesh).geometry?.dispose(); }

    const { pele, camisa, corPerna, tenis } = o;
    // pernas: calça inteira ou shorts com canela de fora
    for (const leg of [this.legL, this.legR]) {
      if (o.perna === 'saia') {
        leg.add(box(0.16, 0.5, 0.17, pele, 0, -0.38));
        leg.add(box(0.17, 0.06, 0.18, '#f4f1ea', 0, -0.6));
      } else if (o.perna === 'shorts') {
        leg.add(box(0.22, 0.3, 0.24, corPerna, 0, -0.15));
        leg.add(box(0.16, 0.34, 0.17, pele, 0, -0.46));
        leg.add(box(0.17, 0.06, 0.18, '#f4f1ea', 0, -0.6)); // meia
      } else {
        leg.add(box(0.2, 0.62, 0.22, corPerna, 0, -0.31));
      }
      // tênis: sola + corpo + bico
      leg.add(box(0.24, 0.05, 0.36, '#e8e2d6', 0, -0.715, 0.05));
      leg.add(box(0.22, 0.1, 0.3, tenis, 0, -0.65, 0.04));
      leg.add(box(0.18, 0.06, 0.08, tenis, 0, -0.66, 0.2));
    }
    // tronco
    const mulher = o.corpo === 'mulher';
    const tw = mulher ? 0.44 : 0.52;
    if (mulher) {
      this.hip.add(box(0.38, 0.3, 0.27, camisa, 0, 0.47)); // peito/ombros mais estreitos
      this.hip.add(box(0.36, 0.2, 0.26, camisa, 0, 0.22)); // cintura
      this.hip.add(box(0.44, 0.14, 0.28, camisa, 0, 0.07)); // quadril
      this.hip.add(box(0.44, 0.12, 0.27, camisa, 0, 0.56));
    } else {
      this.hip.add(box(0.52, 0.62, 0.3, camisa, 0, 0.31));
    }
    this.hip.add(box(0.32, 0.08, 0.31, shade(camisa, -0.12), 0, 0.6)); // gola
    if (o.listra) this.hip.add(box(tw + 0.01, 0.07, mulher ? 0.28 : 0.31, camisa === '#a3e635' ? '#1f5f66' : '#a3e635', 0, 0.46));
    if (o.perna === 'saia') {
      const sk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.36, 0.34, 8), mat(corPerna));
      sk.position.y = -0.1; sk.castShadow = true; this.hip.add(sk);
    } else {
      this.hip.add(box(tw + 0.01, 0.06, 0.29, shade(corPerna, -0.15), 0, 0.02)); // cinto
    }
    this.armL.position.set(-(tw / 2 + 0.08), 0.58, 0); this.armR.position.set(tw / 2 + 0.08, 0.58, 0);
    for (const arm of [this.armL, this.armR]) {
      arm.add(box(0.15, 0.3, 0.17, camisa, 0, -0.13));
      arm.add(box(0.13, 0.32, 0.15, pele, 0, -0.42));
    }
    // cabeça
    const hd = this.head;
    hd.add(box(0.4, 0.4, 0.38, pele, 0, 0.22));
    this.buildHair(o.estiloCabelo, o.cabelo, o.chapeu !== 'nenhum');
    this.buildEyes(o.olhos);
    if (mulher) {
      for (const x of [-0.09, 0.09]) {
        hd.add(box(0.09, 0.025, 0.02, '#2b2d31', x, 0.315, 0.197)); // cílios
        hd.add(box(0.025, 0.04, 0.02, '#2b2d31', x + (x < 0 ? -0.05 : 0.05), 0.32, 0.197));
        hd.add(box(0.07, 0.04, 0.012, '#e8909a', x + (x < 0 ? -0.04 : 0.04), 0.18, 0.196)); // bochecha
      }
      // mechas na frente do rosto (exceto careca/black)
      if (!['careca', 'black'].includes(o.estiloCabelo)) {
        hd.add(box(0.07, 0.3, 0.08, o.cabelo, -0.2, 0.26, 0.15));
        hd.add(box(0.07, 0.3, 0.08, o.cabelo, 0.2, 0.26, 0.15));
      }
    }
    this.buildMouth(o.boca, o.cabelo, mulher);
    this.buildHat(o.chapeu, o.corChapeu);
  }

  private buildHair(kind: string, c: string, hat: boolean) {
    const hd = this.head;
    if (kind === 'careca') return;
    if (kind === 'black') {
      if (!hat) hd.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 1), mat(c)).translateY(0.42).translateZ(-0.04));
      else hd.add(box(0.5, 0.2, 0.46, c, 0, 0.36, -0.02));
      return;
    }
    hd.add(box(0.43, 0.12, 0.42, c, 0, 0.42));
    hd.add(box(0.43, 0.22, 0.08, c, 0, 0.33, -0.18));
    hd.add(box(0.44, 0.06, 0.1, c, 0, 0.39, 0.17)); // franja
    if (kind === 'longo') {
      hd.add(box(0.44, 0.5, 0.1, c, 0, 0.14, -0.19));
      hd.add(box(0.06, 0.42, 0.3, c, -0.215, 0.18, -0.03));
      hd.add(box(0.06, 0.42, 0.3, c, 0.215, 0.18, -0.03));
    } else if (kind === 'rabo') {
      hd.add(box(0.1, 0.1, 0.1, '#a3e635', 0, 0.36, -0.25));
      const tail = box(0.12, 0.38, 0.12, c, 0, 0.18, -0.29); tail.rotation.x = 0.25; hd.add(tail);
    } else if (kind === 'coque') {
      if (!hat) hd.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 0), mat(c)).translateY(0.56).translateZ(-0.08));
      else hd.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), mat(c)).translateY(0.38).translateZ(-0.26));
    }
  }

  private buildEyes(kind: string) {
    const hd = this.head, z = 0.195, y = 0.27;
    const dark = '#2b2d31';
    if (kind === 'feliz') {
      for (const x of [-0.09, 0.09]) {
        const l = box(0.06, 0.025, 0.02, dark, x - 0.025, y, z); l.rotation.z = 0.6; hd.add(l);
        const r = box(0.06, 0.025, 0.02, dark, x + 0.025, y, z); r.rotation.z = -0.6; hd.add(r);
      }
    } else if (kind === 'grandes') {
      for (const x of [-0.09, 0.09]) { hd.add(box(0.1, 0.11, 0.02, '#ffffff', x, y, z)); hd.add(box(0.05, 0.06, 0.025, dark, x + 0.01, y - 0.01, z + 0.004)); }
    } else {
      for (const x of [-0.09, 0.09]) hd.add(box(0.055, 0.065, 0.02, dark, x, y, z));
    }
    if (kind === 'oculos' || kind === 'escuros') {
      const frame = '#2b2d31';
      for (const x of [-0.09, 0.09]) {
        hd.add(box(0.12, 0.02, 0.02, frame, x, y + 0.05, z + 0.015));
        hd.add(box(0.12, 0.02, 0.02, frame, x, y - 0.05, z + 0.015));
        hd.add(box(0.02, 0.12, 0.02, frame, x - 0.06, y, z + 0.015));
        hd.add(box(0.02, 0.12, 0.02, frame, x + 0.06, y, z + 0.015));
        if (kind === 'escuros') hd.add(box(0.11, 0.09, 0.015, '#1a1c20', x, y, z + 0.012));
      }
      hd.add(box(0.06, 0.02, 0.02, frame, 0, y + 0.02, z + 0.015));
    }
  }

  private buildMouth(kind: string, cabelo: string, mulher = false) {
    const hd = this.head, z = 0.196, y = 0.13;
    const dark = mulher ? '#b5484f' : '#5a2a26';
    if (kind === 'sorriso') {
      hd.add(box(0.12, 0.025, 0.02, dark, 0, y, z));
      hd.add(box(0.03, 0.025, 0.02, dark, -0.07, y + 0.02, z));
      hd.add(box(0.03, 0.025, 0.02, dark, 0.07, y + 0.02, z));
    } else if (kind === 'aberta') {
      hd.add(box(0.14, 0.07, 0.02, dark, 0, y, z));
      hd.add(box(0.12, 0.02, 0.022, '#ffffff', 0, y + 0.025, z));
    } else if (kind === 'o') {
      hd.add(box(0.06, 0.07, 0.02, dark, 0, y, z));
    } else if (kind === 'bigode') {
      hd.add(box(0.2, 0.045, 0.03, cabelo, 0, y + 0.04, z + 0.005));
      hd.add(box(0.08, 0.02, 0.02, dark, 0, y - 0.01, z));
    } else {
      hd.add(box(0.1, 0.022, 0.02, dark, 0, y, z));
    }
  }

  private buildHat(kind: string, color: string) {
    const hd = this.head;
    if (kind === 'bone') {
      hd.add(box(0.45, 0.12, 0.45, color, 0, 0.48));
      hd.add(box(0.36, 0.04, 0.24, color, 0, 0.44, 0.3));
      hd.add(box(0.06, 0.03, 0.06, shade(color, 0.2), 0, 0.555));
    } else if (kind === 'gorro') {
      hd.add(box(0.45, 0.2, 0.44, color, 0, 0.5));
      hd.add(box(0.47, 0.07, 0.46, shade(color, -0.15), 0, 0.42));
      hd.add(cyl(0.07, 0.07, 0.1, '#f4f1ea', 0, 0.64, 0, 6));
    } else if (kind === 'cartola') {
      hd.add(cyl(0.34, 0.34, 0.04, color, 0, 0.44, 0, 10));
      hd.add(cyl(0.2, 0.21, 0.36, color, 0, 0.64, 0, 10));
      hd.add(cyl(0.215, 0.215, 0.06, '#a3e635', 0, 0.49, 0, 10));
    } else if (kind === 'palha') {
      hd.add(cyl(0.42, 0.44, 0.04, '#d9b96a', 0, 0.44, 0, 10));
      hd.add(cyl(0.21, 0.24, 0.18, '#e2c57a', 0, 0.55, 0, 10));
      hd.add(cyl(0.245, 0.245, 0.05, color, 0, 0.49, 0, 10));
    } else if (kind === 'festa') {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.42, 8), mat(color));
      cone.position.set(0.04, 0.62, 0); cone.rotation.z = -0.15; cone.castShadow = true;
      hd.add(cone);
      hd.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 0), mat('#f6d776')).translateX(0.075).translateY(0.83));
    }
  }

  wave() { this.waveT = 1.6; }

  /** speed em m/s */
  animate(dt: number, speed: number, t: number, air = false) {
    const s = Math.min(speed / 6.5, 1);
    this.phase += dt * (4 + speed * 1.55);
    const sw = Math.sin(this.phase) * (0.15 + s * 0.75) * Math.min(speed / 1.2, 1);
    this.legL.rotation.x = sw; this.legR.rotation.x = -sw;
    this.armL.rotation.x = -sw * 0.9; this.armR.rotation.x = sw * 0.9;
    this.armL.rotation.z = 0.06; this.armR.rotation.z = -0.06;
    const bob = speed > 0.2 ? Math.abs(Math.cos(this.phase)) * 0.06 * (0.5 + s) : Math.sin(t * 2) * 0.012;
    this.body.position.y = bob;
    this.body.rotation.x = s * 0.12;
    this.head.rotation.y = speed < 0.2 ? Math.sin(t * 0.6) * 0.18 : 0;
    if (air) {
      this.legL.rotation.x = -0.5; this.legR.rotation.x = 0.35;
      this.armL.rotation.x = -0.4; this.armR.rotation.x = -0.4;
      this.armL.rotation.z = -0.7; this.armR.rotation.z = 0.7;
    }
    if (this.waveT > 0) {
      this.waveT -= dt;
      this.armR.rotation.x = -2.6;
      this.armR.rotation.z = -0.3 + Math.sin(this.waveT * 14) * 0.35;
    }
  }
}

function shade(hex: string, amt: number) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amt)));
  return '#' + c.getHexString();
}
