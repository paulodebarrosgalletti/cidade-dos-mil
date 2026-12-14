import * as THREE from 'three';
import type { CollisionWorld } from '../player/collision';

/** Easter eggs do canal, escondidos fora da ilha da cidade (só quem sai explorando acha). */
/** emblema de cada easter egg (aparece ao lado do nome) */
export const EMBLEMAS: Record<string, { icone: string; nome: string }> = {
  posto: { icone: '⛽', nome: 'Sobrevivente do Posto 03:33' },
  lab: { icone: '🧪', nome: 'Cientista do Laboratório' },
  airdrop: { icone: '🪂', nome: 'Pegou o airdrop' },
};
export const emblemasValidos = (l: unknown): string[] => (Array.isArray(l) ? [...new Set(l.filter((x): x is string => typeof x === 'string' && x in EMBLEMAS))] : []);
export interface Egg { id: string; titulo: string; texto: string; pos: THREE.Vector3; raio: number; }

const mat = (color: number | string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me.position.set(x, y, z); me.castShadow = true; me.receiveShadow = true; return me;
};
function placa(txt: string, sub: string, bg: string, fg: string, w = 4, h = 1.2) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
  const g = c.getContext('2d')!;
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 ${Math.round(c.height * 0.42)}px Sora, sans-serif`; g.fillText(txt, c.width / 2, c.height * (sub ? 0.4 : 0.5));
  if (sub) { g.font = `500 ${Math.round(c.height * 0.2)}px Inter, sans-serif`; g.fillText(sub, c.width / 2, c.height * 0.78); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35 }));
}

export class Eggs {
  group = new THREE.Group();
  eggs: Egg[] = [];
  private luzPosto!: THREE.PointLight;
  private telaPosto!: THREE.MeshStandardMaterial;
  private sol!: THREE.Group;
  private drop!: THREE.Group;
  private dropBase = new THREE.Vector3();

  constructor(scene: THREE.Scene, H: number, col: CollisionWorld) {
    scene.add(this.group);
    const d = H + 22;
    this.posto(new THREE.Vector3(d, 0, -d), col);
    this.lab(new THREE.Vector3(-d, 0, d), col);
    this.airdrop(new THREE.Vector3(d, 0, d));
  }

  // 1) Posto 03:33 (vídeo de terror IA vs IA)
  private posto(p: THREE.Vector3, col: CollisionWorld) {
    const g = new THREE.Group(); g.position.copy(p); g.rotation.y = Math.PI * 0.75;
    const escuro = mat(0x2a2d33), cinza = mat(0x6b7078), verm = mat(0x7a1d1d);
    g.add(box(12, 0.15, 8, mat(0x3a3d42), 0, 0.02, 0));
    g.add(box(10, 0.5, 7, escuro, 0, 4.2, 0));                       // cobertura
    for (const [x, z] of [[-4, -2.8], [4, -2.8], [-4, 2.8], [4, 2.8]]) g.add(box(0.35, 4, 0.35, cinza, x, 2, z));
    for (const x of [-1.6, 1.6]) { g.add(box(0.8, 1.6, 0.5, verm, x, 0.8, 0)); g.add(box(0.6, 0.4, 0.52, mat(0x111111), x, 1.25, 0)); }
    g.add(box(5, 3, 4, escuro, 0, 1.5, -7));                            // lojinha
    const vidro = new THREE.MeshStandardMaterial({ color: 0x222831, emissive: 0x9fd3ff, emissiveIntensity: 0.25 });
    this.telaPosto = vidro;
    g.add(box(3.2, 1.6, 0.05, vidro, 0, 1.6, -4.98));
    const s = placa('POSTO 03:33', 'aberto 24h · ou quase', '#111', '#e5483b', 5, 1.4); s.position.set(0, 5.4, 3.55); g.add(s);
    const s2 = s.clone(); s2.rotation.y = Math.PI; s2.position.z = -3.55 + 0.0; g.add(s2);
    this.luzPosto = new THREE.PointLight(0xff4a3d, 18, 18); this.luzPosto.position.set(0, 3.6, 0); g.add(this.luzPosto);
    this.group.add(g);
    col.add({ kind: 'box', minX: p.x - 3, minZ: p.z - 3, maxX: p.x + 3, maxZ: p.z + 3 });
    this.eggs.push({ id: 'posto', titulo: 'Posto 03:33', texto: 'Você achou o posto do vídeo de terror. Não fica aqui depois das 3 da manhã…', pos: p, raio: 9 });
  }

  // 2) Laboratório com o sol do Claude girando (IA vs IA)
  private lab(p: THREE.Vector3, col: CollisionWorld) {
    const g = new THREE.Group(); g.position.copy(p); g.rotation.y = -Math.PI * 0.25;
    g.add(box(9, 4, 7, mat(0xe9ecef), 0, 2, 0));
    g.add(box(9.4, 0.4, 7.4, mat(0x1f5f66), 0, 4.2, 0));
    g.add(box(1.6, 2.6, 0.1, mat(0x1f5f66), 0, 1.3, 3.52));
    for (const x of [-3, 3]) g.add(box(1.8, 1.2, 0.1, new THREE.MeshStandardMaterial({ color: 0x9be7ff, emissive: 0x5ad0ff, emissiveIntensity: 0.4 }), x, 2.4, 3.52));
    const s = placa('LABORATÓRIO', 'Paulo Galletti · IA vs IA', '#a3e635', '#17171a', 6, 1.3); s.position.set(0, 5.3, 3.3); g.add(s);
    // sol do Claude: raios em volta de um núcleo
    this.sol = new THREE.Group(); this.sol.position.set(0, 8, 0);
    const laranja = new THREE.MeshStandardMaterial({ color: 0xd97757, emissive: 0xd97757, emissiveIntensity: 0.45, roughness: 0.5 });
    this.sol.add(new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 12), laranja));
    for (let i = 0; i < 12; i++) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.9, 0.32), laranja);
      const a = (i / 12) * Math.PI * 2, L = i % 2 ? 1.25 : 1.55;
      r.position.set(Math.cos(a) * L, Math.sin(a) * L, 0); r.rotation.z = a - Math.PI / 2; this.sol.add(r);
    }
    g.add(this.sol);
    this.group.add(g);
    col.add({ kind: 'box', minX: p.x - 5, minZ: p.z - 5, maxX: p.x + 5, maxZ: p.z + 5 });
    this.eggs.push({ id: 'lab', titulo: 'Laboratório secreto', texto: 'O lugar onde as IAs brigam pra ver quem faz o melhor jogo. Qual vai ser o próximo desafio?', pos: p, raio: 9 });
  }

  // 3) Airdrop do Free Fire descendo de paraquedas, em loop
  private airdrop(p: THREE.Vector3) {
    this.drop = new THREE.Group(); this.dropBase.copy(p);
    const caixa = box(1.6, 1.6, 1.6, mat(0xf2a541), 0, 0.8, 0);
    this.drop.add(caixa, box(1.66, 0.25, 1.66, mat(0x1f5f66), 0, 0.8, 0), box(0.25, 1.66, 1.66, mat(0x1f5f66), 0, 0.8, 0));
    const para = new THREE.Mesh(new THREE.SphereGeometry(3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe5483b, side: THREE.DoubleSide, roughness: 0.7 }));
    para.position.y = 6; this.drop.add(para);
    for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 5.2), mat(0xffffff));
      l.position.set(x / 2, 3.7, z / 2); l.lookAt(new THREE.Vector3(x * 1.2, 6, z * 1.2)); l.rotateX(Math.PI / 2); this.drop.add(l);
    }
    const fumaca = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.6, 12, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.25, depthWrite: false }));
    fumaca.position.y = 6; this.drop.add(fumaca);
    this.drop.position.copy(p);
    this.group.add(this.drop);
    this.eggs.push({ id: 'airdrop', titulo: 'BOOYAH!', texto: 'Você pegou o airdrop. Lembrança do Free Fire feito por IA.', pos: p, raio: 4 });
  }

  update(dt: number, t: number) {
    this.sol.rotation.z -= dt * 0.8;
    this.sol.position.y = 8 + Math.sin(t * 1.5) * 0.25;
    // luz do posto falhando
    const falha = Math.sin(t * 13) * Math.sin(t * 3.7) > 0.55 || (t % 7) < 0.15;
    this.luzPosto.intensity = falha ? 1 : 18;
    this.telaPosto.emissiveIntensity = falha ? 0.02 : 0.25;
    // airdrop cai em 14 s e fica 6 s no chão
    const c = t % 20, y = c < 14 ? (1 - c / 14) * 40 : 0;
    this.drop.position.y = y;
    this.drop.rotation.y = t * 0.3;
    this.drop.children.forEach((ch, i) => { if (i >= 3) ch.visible = y > 0.2; });
  }

  /** egg ao alcance do jogador (o airdrop só conta quando está no chão) */
  near(p: THREE.Vector3): Egg | null {
    for (const e of this.eggs) {
      if (e.id === 'airdrop' && this.drop.position.y > 0.5) continue;
      if (Math.hypot(p.x - e.pos.x, p.z - e.pos.z) < e.raio) return e;
    }
    return null;
  }
}
