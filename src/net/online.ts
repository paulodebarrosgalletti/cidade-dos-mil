import * as THREE from 'three';
import { createClient, type RealtimeChannel } from '@supabase/supabase-js';
import { Avatar, type Outfit } from '../player/avatar';
import { CONFIG } from '../config';

/** Multiplayer leve: Supabase Realtime (presença + broadcast). Sem chat; nome só da lista de membros ou "Visitante". */
interface Remoto { avatar: Avatar; alvo: THREE.Vector3; rot: number; vel: number; nome: string; placa: THREE.Sprite; visto: number; }

function spriteNome(txt: string) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const g = c.getContext('2d')!;
  g.font = '600 46px Inter, sans-serif';
  const w = Math.min(500, g.measureText(txt).width + 44);
  g.fillStyle = 'rgba(17,17,20,.78)'; g.beginPath(); g.roundRect((512 - w) / 2, 14, w, 68, 34); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 256, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, transparent: true }));
  s.scale.set(2.6, 0.49, 1); s.position.y = 2.55; return s;
}

export class Online {
  private canal: RealtimeChannel | null = null;
  private outros = new Map<string, Remoto>();
  private id = Math.random().toString(36).slice(2, 10);
  private envio = 0;
  private ultimo = '';
  onCount: (n: number) => void = () => {};
  ativo = false;

  constructor(private scene: THREE.Scene, private nome: string, private outfit: () => Outfit) {}

  start() {
    const { url, anonKey } = CONFIG.online;
    if (!url || !anonKey) return;
    const sb = createClient(url, anonKey, { realtime: { params: { eventsPerSecond: 10 } } });
    const ch = sb.channel('cidade-dos-mil', { config: { presence: { key: this.id }, broadcast: { self: false } } });
    ch.on('broadcast', { event: 'p' }, ({ payload }) => this.recebe(payload));
    ch.on('broadcast', { event: 'o' }, ({ payload }) => { const r = this.outros.get(payload.id); if (r) r.avatar.setOutfit(payload.o); });
    ch.on('presence', { event: 'sync' }, () => {
      const st = ch.presenceState() as Record<string, { nome: string; o: Outfit }[]>;
      for (const [k, v] of Object.entries(st)) if (k !== this.id && v[0]) this.garante(k, v[0].nome, v[0].o);
      for (const k of [...this.outros.keys()]) if (!st[k]) this.remove(k);
      this.onCount(Object.keys(st).length);
    });
    ch.subscribe(async (s) => { if (s === 'SUBSCRIBED') { this.ativo = true; await ch.track({ nome: this.nome, o: this.outfit() }); } });
    this.canal = ch;
  }

  setNome(n: string) { this.nome = n; this.canal?.track({ nome: n, o: this.outfit() }); }
  outfitMudou() { this.canal?.send({ type: 'broadcast', event: 'o', payload: { id: this.id, o: this.outfit() } }); this.canal?.track({ nome: this.nome, o: this.outfit() }); }

  private garante(id: string, nome: string, o: Outfit) {
    let r = this.outros.get(id);
    if (!r) {
      const avatar = new Avatar(o);
      const placa = spriteNome(nome);
      avatar.root.add(placa);
      avatar.root.visible = false;
      this.scene.add(avatar.root);
      r = { avatar, alvo: new THREE.Vector3(), rot: 0, vel: 0, nome, placa, visto: 0 };
      this.outros.set(id, r);
    } else if (r.nome !== nome) {
      r.avatar.root.remove(r.placa); r.placa = spriteNome(nome); r.avatar.root.add(r.placa); r.nome = nome;
    }
    return r;
  }
  private remove(id: string) { const r = this.outros.get(id); if (r) { this.scene.remove(r.avatar.root); this.outros.delete(id); } }

  private recebe(p: { id: string; x: number; y: number; z: number; r: number; v: number }) {
    const r = this.outros.get(p.id); if (!r) return;
    r.alvo.set(p.x, p.y, p.z); r.rot = p.r; r.vel = p.v;
    if (!r.avatar.root.visible) { r.avatar.root.position.copy(r.alvo); r.avatar.root.visible = true; }
  }

  /** chamado a cada quadro: envia a própria posição (até 5x/s, só quando muda) e interpola os outros */
  update(dt: number, t: number, pos: THREE.Vector3, rot: number, vel: number) {
    if (!this.canal || !this.ativo) return;
    this.envio -= dt;
    const k = `${pos.x.toFixed(1)},${pos.y.toFixed(1)},${pos.z.toFixed(1)},${rot.toFixed(1)}`;
    if (this.envio <= 0 && (k !== this.ultimo || this.envio < -3)) {
      this.envio = 0.2; this.ultimo = k;
      this.canal.send({ type: 'broadcast', event: 'p', payload: { id: this.id, x: +pos.x.toFixed(2), y: +pos.y.toFixed(2), z: +pos.z.toFixed(2), r: +rot.toFixed(2), v: +vel.toFixed(1) } });
    }
    for (const r of this.outros.values()) {
      const a = r.avatar.root;
      a.position.lerp(r.alvo, Math.min(1, dt * 8));
      let d = r.rot - a.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      a.rotation.y += d * Math.min(1, dt * 10);
      const andando = a.position.distanceTo(r.alvo) > 0.05 ? r.vel : 0;
      r.avatar.animate(dt, andando, t, false);
    }
  }
}
