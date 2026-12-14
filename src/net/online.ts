import * as THREE from 'three';
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import { Avatar, type Outfit } from '../player/avatar';
import { CONFIG } from '../config';
import { limpaTexto, limpaNome } from './filtro';
import { Amigos } from './amigos';
import { EMBLEMAS, emblemasValidos } from '../world/eggs';

/** Multiplayer: Supabase Realtime.
 *  - canal público "cidade-dos-mil": presença + posição (todo mundo, com ou sem login)
 *  - canal privado "cidade-chat": só usuários logados com Discord (RLS no realtime.messages)
 *  O filtro de palavras roda em quem RECEBE, então um cliente adulterado não escapa dele. */
interface Remoto { eg: string[]; uid: string | null; avatar: Avatar; alvo: THREE.Vector3; rot: number; vel: number; nome: string; placa: THREE.Sprite; balao: THREE.Sprite | null; balaoT: number; }

function sprite(txt: string, opts: { bg: string; fg: string; font: number; maxW: number; y: number; h: number }) {
  const c = document.createElement('canvas'); const W = 1024, Hc = Math.round(opts.font * 2.2);
  c.width = W; c.height = Hc;
  const g = c.getContext('2d')!;
  g.font = `600 ${opts.font}px Inter, sans-serif`;
  let t = txt; while (g.measureText(t).width > opts.maxW && t.length > 3) t = t.slice(0, -2);
  if (t !== txt) t = t.slice(0, -1) + '…';
  const w = Math.min(W - 8, g.measureText(t).width + opts.font);
  g.fillStyle = opts.bg; g.beginPath(); g.roundRect((W - w) / 2, 4, w, Hc - 8, (Hc - 8) / 2); g.fill();
  g.fillStyle = opts.fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, W / 2, Hc / 2 + 2);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true }));
  s.scale.set(opts.h * (W / Hc), opts.h, 1); s.position.y = opts.y; return s;
}
const rotulo = (n: string, eg: string[]) => (eg.length ? `${n}  ${eg.map((e) => EMBLEMAS[e].icone).join('')}` : n);
const spriteNome = (n: string) => sprite(n, { bg: 'rgba(17,17,20,.78)', fg: '#fff', font: 46, maxW: 600, y: 2.55, h: 0.48 });
const spriteBalao = (n: string) => sprite(n, { bg: 'rgba(255,255,255,.95)', fg: '#17171a', font: 44, maxW: 940, y: 3.2, h: 0.46 });

export class Online {
  sb: SupabaseClient | null = null;
  private canal: RealtimeChannel | null = null;
  private chat: RealtimeChannel | null = null;
  private outros = new Map<string, Remoto>();
  private id = Math.random().toString(36).slice(2, 10);
  private envio = 0;
  private ultimo = '';
  private ultimoChat = 0;
  private meuBalao: THREE.Sprite | null = null;
  private meuBalaoT = 0;
  onCount: (n: number) => void = () => {};
  onLogin: (nome: string | null) => void = () => {};
  onEmblemas: (l: string[]) => void = (l) => this.setEmblemas(l);
  ativo = false;
  logado = false;
  uid: string | null = null;
  emblemas: string[] = [];
  amigos: Amigos | null = null;

  constructor(private scene: THREE.Scene, private nome: string, private outfit: () => Outfit, private eu: THREE.Object3D) {}

  async start() {
    const { url, anonKey } = CONFIG.online;
    if (!url || !anonKey) return;
    this.sb = createClient(url, anonKey, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true }, realtime: { params: { eventsPerSecond: 10 } } });
    const { data } = await this.sb.auth.getSession();
    if (data.session) await this.entrou(data.session.user.user_metadata, data.session.user.id);
    this.sb.auth.onAuthStateChange((ev, s) => { if (ev === 'SIGNED_IN' && s && !this.logado) this.entrou(s.user.user_metadata, s.user.id); });
    if (location.search.includes('code=')) history.replaceState(null, '', location.pathname);

    const ch = this.sb.channel('cidade-dos-mil-v2', { config: { presence: { key: this.id }, broadcast: { self: false } } });
    ch.on('broadcast', { event: 'p' }, ({ payload }) => this.recebe(payload));
    ch.on('broadcast', { event: 'o' }, ({ payload }) => { const r = this.outros.get(payload.id); if (r) r.avatar.setOutfit(payload.o); });
    ch.on('presence', { event: 'sync' }, () => {
      const st = ch.presenceState() as Record<string, { nome: string; o: Outfit; uid?: string; eg?: string[] }[]>;
      for (const [k, v] of Object.entries(st)) if (k !== this.id && v[0]) { const r = this.garante(k, limpaNome(v[0].nome), v[0].o, emblemasValidos(v[0].eg)); r.uid = typeof v[0].uid === 'string' ? v[0].uid : null; }
      for (const k of [...this.outros.keys()]) if (!st[k]) this.remove(k);
      this.onCount(Object.keys(st).length);
    });
    ch.subscribe(async (s) => { if (s === 'SUBSCRIBED') { this.ativo = true; await ch.track(this.meu()); } });
    this.canal = ch;
  }

  private async entrou(meta: Record<string, any>, uid: string) {
    this.uid = uid;
    const n = limpaNome(meta?.custom_claims?.global_name || meta?.full_name || meta?.name || meta?.user_name || 'Membro');
    this.logado = true;
    this.setNome(n);
    this.onLogin(n);
    if (!this.sb || this.chat) return;
    this.amigos = new Amigos(this.sb);
    this.amigos.iniciar(uid, n).then(async () => { const salvos = await this.amigos!.lerEmblemas(); this.onEmblemas([...new Set([...this.emblemas, ...salvos])]); this.onLogin(n); });
    await this.sb.realtime.setAuth();
    const c = this.sb.channel('cidade-chat', { config: { private: true, broadcast: { self: false } } });
    c.on('broadcast', { event: 'm' }, ({ payload }) => this.balao(payload.id, payload.t));
    c.subscribe();
    this.chat = c;
  }

  login() { this.sb?.auth.signInWithOAuth({ provider: 'discord', options: { redirectTo: location.origin + location.pathname, scopes: 'identify' } }); }
  async logout() { await this.sb?.auth.signOut(); location.reload(); }

  /** envia mensagem: até 80 caracteres, 1 a cada 2 s; volta false se não mandou */
  enviar(txt: string) {
    const t = limpaTexto(txt).slice(0, 80);
    const agora = performance.now();
    if (!this.chat || !t || agora - this.ultimoChat < 2000) return false;
    this.ultimoChat = agora;
    this.chat.send({ type: 'broadcast', event: 'm', payload: { id: this.id, t } });
    this.balao(null, t);
    return true;
  }

  private meu() { return { nome: this.nome, o: this.outfit(), uid: this.uid ?? undefined, eg: this.emblemas }; }
  setEmblemas(l: string[]) { this.emblemas = emblemasValidos(l); this.canal?.track(this.meu()); this.amigos?.salvarEmblemas(this.emblemas); }
  setNome(n: string) { this.nome = n; this.canal?.track(this.meu()); }
  /** jogadores online agora (sem contar você) */
  jogadores() { return [...this.outros.entries()].filter(([, r]) => r.avatar.root.visible).map(([id, r]) => ({ id, nome: r.nome, uid: r.uid, eg: r.eg, pos: r.avatar.root.position })); }
  get nomeAtual() { return this.nome; }
  outfitMudou() { this.canal?.send({ type: 'broadcast', event: 'o', payload: { id: this.id, o: this.outfit() } }); this.canal?.track(this.meu()); }

  private balao(id: string | null, txt: string) {
    const t = limpaTexto(String(txt ?? '')).slice(0, 80);
    if (!t) return;
    if (id === null) {
      if (this.meuBalao) this.eu.remove(this.meuBalao);
      this.meuBalao = spriteBalao(t); this.eu.add(this.meuBalao); this.meuBalaoT = 6; return;
    }
    const r = this.outros.get(id); if (!r) return;
    if (r.balao) r.avatar.root.remove(r.balao);
    r.balao = spriteBalao(t); r.avatar.root.add(r.balao); r.balaoT = 6;
  }

  private garante(id: string, nome: string, o: Outfit, eg: string[] = []) {
    let r = this.outros.get(id);
    if (!r) {
      const avatar = new Avatar(o);
      const placa = spriteNome(rotulo(nome, eg));
      avatar.root.add(placa);
      avatar.root.visible = false;
      this.scene.add(avatar.root);
      r = { eg, uid: null, avatar, alvo: new THREE.Vector3(), rot: 0, vel: 0, nome, placa, balao: null, balaoT: 0 };
      this.outros.set(id, r);
    } else if (r.nome !== nome || r.eg.join() !== eg.join()) {
      r.avatar.root.remove(r.placa); r.placa = spriteNome(rotulo(nome, eg)); r.avatar.root.add(r.placa); r.nome = nome; r.eg = eg;
    }
    return r;
  }
  private remove(id: string) { const r = this.outros.get(id); if (r) { this.scene.remove(r.avatar.root); this.outros.delete(id); } }

  private recebe(p: { id: string; x: number; y: number; z: number; r: number; v: number }) {
    const r = this.outros.get(p.id); if (!r || ![p.x, p.y, p.z, p.r].every(Number.isFinite)) return;
    r.alvo.set(p.x, p.y, p.z); r.rot = p.r; r.vel = Math.min(12, Math.abs(+p.v || 0));
    if (!r.avatar.root.visible) { r.avatar.root.position.copy(r.alvo); r.avatar.root.visible = true; }
  }

  update(dt: number, t: number, pos: THREE.Vector3, rot: number, vel: number) {
    if (this.meuBalaoT > 0) { this.meuBalaoT -= dt; if (this.meuBalaoT <= 0 && this.meuBalao) { this.eu.remove(this.meuBalao); this.meuBalao = null; } }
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
      r.avatar.animate(dt, a.position.distanceTo(r.alvo) > 0.05 ? r.vel : 0, t, false);
      if (r.balaoT > 0) { r.balaoT -= dt; if (r.balaoT <= 0 && r.balao) { a.remove(r.balao); r.balao = null; } }
    }
  }
}
