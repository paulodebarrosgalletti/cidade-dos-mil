import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildCity, type City, type HouseInfo } from '../world/city';
import { buildSky, type Sky } from '../world/sky';
import { LabelPool } from '../world/labels';
import { groundHeight } from '../world/layout';
import { GIFT_POS } from '../world/plaza';
import { Eggs, EMBLEMAS } from '../world/eggs';
import { Online } from '../net/online';
import { BLOQUEADOS } from '../data/bloqueio';
import { Avatar, DEFAULT_OUTFIT, OUTFIT_OPTIONS, type Outfit } from '../player/avatar';
import { Traffic } from '../world/traffic';
import { startLiveSubscribers } from '../data/inscritos';
import { Input } from '../player/input';
import { Celebration } from '../effects/celebration';
import { Sfx } from '../effects/audio';
import { buildIndex, search, houseNumber, type Indexed } from '../data/search';
import type { MemberData } from '../data/members';
import { CONFIG } from '../config';

type Mode = 'play' | 'aerial' | 'fly' | 'photo' | 'cinema';
type Quality = 'low' | 'medium' | 'high';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const SPAWN = new THREE.Vector3(0, 0.22, 15);
const WALK = 4.2, RUN = 7.6, RADIUS = 0.4;
export const SHOTS = ['casa_close', 'voo_bairro', 'praca_revelacao', 'festa_final'] as const;

export class Game {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(55, 1, 0.3, 2500);
  clock = new THREE.Clock();
  city!: City;
  sky!: Sky;
  labels!: LabelPool;
  avatar = new Avatar(loadOutfit());
  traffic!: Traffic;
  input: Input;
  celebration!: Celebration;
  sfx = new Sfx();
  index: Indexed[] = [];
  mode: Mode = 'play';
  modal = false;
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  quality: Quality = 'high';

  pos = SPAWN.clone();
  private rotY = Math.PI;
  private speed = 0;
  private jumpY = 0;
  private lookDrop = 0;
  private snapCam = false;
  private jumpV = 0;
  private cam = { yaw: 0, pitch: 0.3, dist: 9, target: new THREE.Vector3() };
  private aerialFocus = new THREE.Vector3();
  private fly: { t: number; dur: number; p0: THREE.Vector3; l0: THREE.Vector3; p1: THREE.Vector3; l1: THREE.Vector3; done: () => void } | null = null;
  private lookAt = new THREE.Vector3();
  private halo!: THREE.Mesh;
  private marker!: THREE.Sprite;
  private markerTime = 0;
  private lastHouse: HouseInfo | null = null;
  private messageTimer = -1;
  private orbit: OrbitControls;
  private shot: { name: string; t: number; dur: number; f: (u: number) => [THREE.Vector3, THREE.Vector3] } | null = null;
  private cineSpeed = 1;
  eggs!: Eggs;
  online!: Online;
  private eggAtual = '';
  private onlinePronto: Promise<void> = Promise.resolve();
  private toastT = 0;
  fps = { frames: 0, time: 0, value: 60, low: 0, downgraded: false };
  private searchSel = 0;
  private searchResults: ReturnType<typeof search> = [];

  constructor(private canvas: HTMLCanvasElement, private data: MemberData) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.input = new Input(canvas);
    this.orbit = new OrbitControls(this.camera, canvas);
    this.orbit.enabled = false;
    this.orbit.enableDamping = true;
    const coarse = matchMedia('(pointer: coarse)').matches;
    this.quality = coarse ? 'medium' : 'high';
    if (coarse) document.body.classList.add('touch');
  }

  async init(onProgress: (p: number, msg: string) => void) {
    this.sky = buildSky(this.scene);
    this.city = await buildCity(this.scene, this.data.members, onProgress);
    this.labels = new LabelPool(this.scene, this.city.houses, 36);
    this.index = buildIndex(this.data.members.filter((m) => this.city.byHouseId.has(m.houseId)));
    this.scene.add(this.avatar.root);
    this.traffic = new Traffic(this.scene, this.city.rings);
    this.celebration = new Celebration(GIFT_POS, new THREE.Vector3(0, 24, -14));
    this.celebration.onBurst = (x) => this.sfx.pop(x / 20);
    this.eggs = new Eggs(this.scene, this.city.half, this.city.collision);
    this.city.collision.bounds = this.city.half + 40;
    this.online = new Online(this.scene, this.nomeSalvo(), () => this.avatar.outfit, this.avatar.root);
    this.online.onCount = (n) => { const el = $('online-pill'); el.hidden = false; el.textContent = `${n} online`; };
    this.online.onLogin = (n) => {
      $('btn-login').hidden = true; $('btn-logout').hidden = false; $('btn-logout').title = `Sair (${n})`;
      $('chat').hidden = false; ($('opt-nome') as HTMLInputElement).disabled = true;
    };
    if (CONFIG.online.url) $('btn-login').hidden = false;
    $('btn-login').addEventListener('click', () => this.online.login());
    $('btn-logout').addEventListener('click', () => this.online.logout());
    const ci = $('chat-input') as HTMLInputElement;
    ci.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { if (this.online.enviar(ci.value)) ci.value = ''; else if (ci.value.trim()) { ci.classList.add('espera'); setTimeout(() => ci.classList.remove('espera'), 400); } }
      if (e.key === 'Escape') ci.blur();
    });
    addEventListener('keydown', (e) => { if (e.key === 'Enter' && this.online.logado && !(e.target as HTMLElement)?.closest?.('input, select, textarea') && this.mode === 'play' && !this.modal) { e.preventDefault(); this.input.reset(); ci.focus(); } });
    document.querySelectorAll<HTMLButtonElement>('#search .tabs button').forEach((b) => b.addEventListener('click', () => { this.sfx.click(); this.setAba(b.dataset.aba as 'casas'); }));
    let pendAntes = 0;
    const ligaAmigos = () => {
      const am = this.online.amigos; if (!am) return;
      am.onChange = () => {
        const pend = am.lista.filter((a) => a.status === 'pendente' && !a.enviadoPorMim);
        if (pend.length > pendAntes) this.toast('Pedido de amizade', `${pend[pend.length - 1].nome} quer ser seu amigo. Abra Encontrar → Amigos.`);
        pendAntes = pend.length;
        this.atualizaContadores();
        if (!$('search').hidden && this.aba !== 'casas') this.renderSearch();
      };
      am.onChange();
    };
    const onLoginAntes = this.online.onLogin;
    this.online.onLogin = (n) => { onLoginAntes(n); ligaAmigos(); };
    this.online.onCount = (n) => { const el = $('online-pill'); el.hidden = false; el.textContent = `${n} online`; this.atualizaContadores(); if (!$('search').hidden && this.aba === 'online') this.renderSearch(); };
    try { this.online.emblemas = JSON.parse(localStorage.getItem('cidade-eggs') ?? '[]'); } catch { /* */ }
    this.online.onEmblemas = (l) => { try { localStorage.setItem('cidade-eggs', JSON.stringify(l)); } catch { /* */ } this.online.setEmblemas(l); };
    this.onlinePronto = this.online.start();
    this.scene.add(this.celebration.group);

    this.halo = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.35, 40), new THREE.MeshBasicMaterial({ color: CONFIG.cores.limao, transparent: true, opacity: 0.85, depthWrite: false }));
    this.halo.rotation.x = -Math.PI / 2;
    this.halo.visible = false;
    this.scene.add(this.halo);
    this.marker = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    this.marker.visible = false;
    this.marker.renderOrder = 10;
    this.scene.add(this.marker);

    this.applyQuality(this.quality);
    this.setReduced(this.reduced);
    this.resetPlayer();
    this.bindUI();
    addEventListener('resize', () => this.resize());
    this.resize();
    this.renderer.compile(this.scene, this.camera);
    onProgress(1, 'Pronto');
  }

  start() {
    this.clock.start();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  // ---------------------------------------------------------------- UI
  private bindUI() {
    const n = this.city.houses.length;
    $('house-count').textContent = n === 1 ? '1 casa da comunidade' : `${n.toLocaleString('pt-BR')} casas da comunidade`;
    if (this.data.demo) $('demo-banner').hidden = false;
    $('hud').hidden = false;
    this.portao();
    if (this.input.touchMode) $('welcome-controls').textContent = 'Joystick à esquerda para andar · arraste à direita para girar a câmera · botão de seta pula';

    const click = (id: string, fn: () => void) => $(id).addEventListener('click', () => { this.sfx.click(); fn(); });
    click('btn-explore', () => this.closeModal('welcome'));
    click('btn-welcome-custom', () => { this.closeModal('welcome'); this.openCustom(); });
    click('btn-custom', () => this.openCustom());
    $('btn-jump').addEventListener('pointerdown', (e) => { e.preventDefault(); this.input.jump(); });
    click('custom-close', () => this.closeCustom());
    click('custom-done', () => this.closeCustom());
    click('custom-random', () => this.randomOutfit());
    this.buildCustomPanel();
    { const dl = $('nomes-lista'); for (const m of this.data.members) if (!BLOQUEADOS.includes(m.displayName)) { const o = document.createElement('option'); o.value = m.displayName; dl.appendChild(o); } }
    startLiveSubscribers((n) => {
      const pill = $('subs-pill');
      pill.textContent = `${n.toLocaleString('pt-BR')} inscritos agora`;
      pill.title = 'Número público do YouTube, atualizado a cada poucos minutos (o YouTube arredonda).';
      pill.classList.add('live');
    });
    click('btn-welcome-find', () => { this.closeModal('welcome'); this.openSearch(); });
    click('btn-find', () => this.openSearch());
    click('search-close', () => this.closeModal('search'));
    click('btn-plaza', () => this.goPlaza());
    click('btn-aerial', () => this.toggleAerial());
    click('btn-photo', () => this.enterPhoto());
    click('btn-settings', () => this.togglePanel('settings'));
    click('settings-close', () => this.togglePanel('settings'));
    click('btn-help', () => this.togglePanel('help'));
    click('help-close', () => this.togglePanel('help'));
    click('house-close', () => ($('house-card').hidden = true));
    click('house-photo', () => this.enterPhoto());
    click('house-plaza', () => this.goPlaza());
    click('msg-close', () => this.closeModal('message'));
    click('btn-action', () => this.action());
    click('btn-replay', () => this.celebrate(false));
    click('photo-save', () => this.savePhoto());
    click('photo-exit', () => this.exitPhoto());
    click('cine-exit', () => this.toggleCinema());
    click('cine-free', () => this.cineFree());
    click('cine-replay', () => this.celebrate(false));
    $('btn-retry').addEventListener('click', () => location.reload());
    document.querySelectorAll<HTMLButtonElement>('[data-shot]').forEach((b) => b.addEventListener('click', () => this.playShot(b.dataset.shot!)));
    const speed = $<HTMLInputElement>('cine-speed');
    speed.addEventListener('input', () => { this.cineSpeed = Number(speed.value); $('cine-speed-v').textContent = String(Math.round(this.cineSpeed * 100) / 100) + '×'; });
    $<HTMLInputElement>('cine-signs').addEventListener('change', (e) => this.setSigns((e.target as HTMLInputElement).checked));
    $<HTMLInputElement>('cine-guide').addEventListener('change', (e) => ($('guide916').hidden = !(e.target as HTMLInputElement).checked));

    // mensagem do presente: texto puro
    $('msg-title').textContent = CONFIG.mensagem.titulo;
    for (const t of CONFIG.mensagem.texto) { const p = document.createElement('p'); p.textContent = t; $('msg-text').appendChild(p); }
    $('msg-author').textContent = CONFIG.mensagem.autor;

    const q = $<HTMLSelectElement>('opt-quality');
    q.value = this.quality;
    q.addEventListener('change', () => this.applyQuality(q.value as Quality));
    const red = $<HTMLInputElement>('opt-reduce');
    red.checked = this.reduced;
    red.addEventListener('change', () => this.setReduced(red.checked));
    $<HTMLInputElement>('opt-sound').addEventListener('change', (e) => (this.sfx.enabled = (e.target as HTMLInputElement).checked));
    $<HTMLInputElement>('opt-signs').addEventListener('change', (e) => this.setSigns((e.target as HTMLInputElement).checked));

    const inp = $<HTMLInputElement>('search-input');
    inp.addEventListener('input', () => this.renderSearch());
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); this.moveSel(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); this.moveSel(-1); }
      else if (e.key === 'Enter') { const m = this.searchResults[this.searchSel]; if (m) this.selectHouse(m.houseId); }
      else if (e.key === 'Escape') this.closeModal('search');
    });

    this.input.onAction = () => this.action();
    addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.closest?.('input, select, textarea')) return;
      if (this.fly && this.mode === 'fly') { this.skipFly(); return; }
      if (e.code === 'F8') { e.preventDefault(); this.toggleCinema(); return; }
      if (this.mode === 'cinema') {
        if (e.code === 'KeyH') document.body.classList.toggle('cine-hidden');
        if (/^Digit[1-4]$/.test(e.code)) this.playShot(SHOTS[Number(e.code.slice(5)) - 1]);
        return;
      }
      if (e.code === 'Escape') {
        if (this.mode === 'photo') this.exitPhoto();
        for (const id of ['search', 'message', 'welcome']) if (!$(id).hidden) this.closeModal(id);
        if (!$('custom').hidden) this.closeCustom();
        $('settings').hidden = $('help').hidden = true;
        return;
      }
      if (this.modal) return;
      if (e.code === 'KeyF') { e.preventDefault(); this.openSearch(); }
      if (e.code === 'KeyV') this.toggleAerial();
      if (e.code === 'KeyC') this.openCustom();
      if (e.code === 'KeyP') { if (this.mode === 'photo') this.exitPhoto(); else this.enterPhoto(); }
    });
    this.canvas.addEventListener('pointerdown', () => { if (this.mode === 'fly') this.skipFly(); });
  }

  private openModal(id: string) { $(id).hidden = false; this.modal = true; this.input.enabled = false; this.input.reset(); this.speed = 0; }
  private closeModal(id: string) {
    $(id).hidden = true;
    this.input.reset();
    this.modal = !['welcome', 'search', 'message', 'custom'].every((x) => $(x).hidden);
    this.input.enabled = !this.modal && this.mode !== 'cinema';
    if (!this.modal) this.canvas.focus();
  }
  private togglePanel(id: string) {
    const el = $(id);
    el.hidden = !el.hidden;
    for (const o of ['settings', 'help']) if (o !== id) $(o).hidden = true;
    if (!el.hidden && id === 'settings') $('fps-info').textContent = `Desempenho atual: ~${Math.round(this.fps.value)} fps`;
  }

  // ---------------------------------------------------------------- personalizar
  private savedCam: { yaw: number; pitch: number; dist: number } | null = null;
  private openCustom() {
    if (this.mode === 'photo') this.exitPhoto();
    if (this.mode === 'aerial') this.setAerial(false);
    if (this.mode !== 'play') return;
    $('house-card').hidden = true;
    this.openModal('custom');
    { let n = ''; try { n = localStorage.getItem('cidade-nome') ?? ''; } catch { /* */ } ($('opt-nome') as HTMLInputElement).value = n; }
    // câmera de frente para o boneco
    this.savedCam = { yaw: this.cam.yaw, pitch: this.cam.pitch, dist: this.cam.dist };
    const wide = innerWidth > 640;
    this.cam.yaw = this.rotY + (wide ? -0.35 : 0);
    this.cam.pitch = 0.12;
    this.cam.dist = wide ? 4.6 : 6.2;
    this.lookDrop = wide ? 0 : 1.9;
    this.snapCam = true;
  }
  /** login obrigatório: a cidade só abre depois de entrar com Discord */
  private portao() {
    if (!CONFIG.online.url) { this.openModal('welcome'); return; }
    const g = $('gate'), b = $<HTMLButtonElement>('gate-login');
    g.hidden = false; this.modal = true; this.input.enabled = false;
    b.addEventListener('click', () => { b.disabled = true; $('gate-txt').textContent = 'Abrindo o Discord…'; this.online.login(); });
    const libera = () => { if (g.hidden) return; g.hidden = true; this.modal = false; this.openModal('welcome'); };
    const antes = this.online.onLogin;
    this.online.onLogin = (n) => { antes(n); libera(); };
    this.onlinePronto.then(() => {
      if (this.online.logado) libera();
      else { b.disabled = false; $('gate-txt').textContent = 'Entrar com Discord'; }
    }).catch(() => { b.disabled = false; $('gate-txt').textContent = 'Entrar com Discord'; });
  }
  private nomeSalvo() {
    let n = ''; try { n = localStorage.getItem('cidade-nome') ?? ''; } catch { /* */ }
    return this.nomeValido(n) ?? 'Visitante ' + Math.floor(1000 + Math.random() * 9000);
  }
  /** só aceita apelidos que existem na cidade (evita nomes ofensivos inventados) */
  private nomeValido(n: string) {
    const m = this.data.members.find((x) => x.displayName.toLowerCase() === n.trim().toLowerCase());
    return m && !BLOQUEADOS.includes(m.displayName) ? m.displayName : null;
  }
  private toast(titulo: string, texto: string) {
    $('toast-title').textContent = titulo; $('toast-text').textContent = texto;
    $('toast').hidden = false; this.toastT = 5;
  }
  private closeCustom() {
    const nv = this.nomeValido(($('opt-nome') as HTMLInputElement).value);
    if (nv && !this.online.logado) { try { localStorage.setItem('cidade-nome', nv); } catch { /* */ } this.online.setNome(nv); }
    this.online.outfitMudou();
    this.closeModal('custom');
    this.lookDrop = 0;
    if (this.savedCam) Object.assign(this.cam, this.savedCam);
    this.snapCam = true;
    this.savedCam = null;
    try { localStorage.setItem(OUTFIT_KEY, JSON.stringify(this.avatar.outfit)); } catch { /* modo privado */ }
  }
  private setOutfit(patch: Partial<Outfit>) {
    this.avatar.setOutfit({ ...this.avatar.outfit, ...patch });
    this.refreshCustomPanel();
  }
  private randomOutfit() {
    const pickA = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
    const O = OUTFIT_OPTIONS;
    this.setOutfit({
      chapeu: pickA(O.chapeu).id, corChapeu: pickA(O.cores.chapeu), camisa: pickA(O.cores.camisa), listra: Math.random() < 0.5,
      olhos: pickA(O.olhos).id, boca: pickA(O.boca).id, perna: pickA(O.perna).id, corPerna: pickA(O.cores.perna),
      tenis: pickA(O.cores.tenis), pele: pickA(O.cores.pele), cabelo: pickA(O.cores.cabelo),
      corpo: pickA(O.corpo).id, estiloCabelo: pickA(O.estiloCabelo).id,
    });
  }
  private buildCustomPanel() {
    const body = $('custom-body');
    const O = OUTFIT_OPTIONS;
    const tabs = ['Corpo', 'Chapéu', 'Rosto', 'Roupa'];
    const bar = document.createElement('div'); bar.className = 'ctabs'; bar.setAttribute('role', 'tablist');
    body.before(bar);
    let tab = 'Corpo';
    const group = (title: string, t = tab) => { const g = document.createElement('div'); g.className = 'cgroup'; g.dataset.tab = t; const h = document.createElement('h3'); h.textContent = title; g.appendChild(h); body.appendChild(g); return g; };
    const showTab = (t: string) => {
      bar.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.setAttribute('aria-selected', String(b.textContent === t)));
      body.querySelectorAll<HTMLElement>('.cgroup').forEach((g) => (g.hidden = g.dataset.tab !== t));
    };
    for (const t of tabs) {
      const b = document.createElement('button'); b.className = 'ctab'; b.textContent = t; b.setAttribute('role', 'tab');
      b.addEventListener('click', () => { this.sfx.click(); showTab(t); });
      bar.appendChild(b);
    }
    const chips = (g: HTMLElement, key: keyof Outfit, opts: readonly { id: string; nome: string }[]) => {
      const w = document.createElement('div'); w.className = 'chips';
      for (const o of opts) {
        const b = document.createElement('button'); b.className = 'chip'; b.textContent = o.nome;
        b.dataset.key = key; b.dataset.val = o.id;
        b.addEventListener('click', () => { this.sfx.click(); this.setOutfit({ [key]: o.id } as Partial<Outfit>); });
        w.appendChild(b);
      }
      g.appendChild(w);
    };
    const swatches = (g: HTMLElement, key: keyof Outfit, cols: readonly string[]) => {
      const w = document.createElement('div'); w.className = 'swatches';
      for (const c of cols) {
        const b = document.createElement('button'); b.className = 'swatch'; b.style.background = c;
        b.setAttribute('aria-label', 'Cor ' + c);
        b.dataset.key = key; b.dataset.val = c;
        b.addEventListener('click', () => { this.sfx.click(); this.setOutfit({ [key]: c } as Partial<Outfit>); });
        w.appendChild(b);
      }
      g.appendChild(w);
    };
    tab = 'Corpo';
    let g = group('Tipo de corpo'); chips(g, 'corpo', O.corpo);
    g = group('Pele'); swatches(g, 'pele', O.cores.pele);
    g = group('Cabelo'); chips(g, 'estiloCabelo', O.estiloCabelo); swatches(g, 'cabelo', O.cores.cabelo);
    tab = 'Chapéu';
    g = group('Chapéu'); chips(g, 'chapeu', O.chapeu);
    g = group('Cor do chapéu'); swatches(g, 'corChapeu', O.cores.chapeu);
    tab = 'Rosto';
    g = group('Olhos'); chips(g, 'olhos', O.olhos);
    g = group('Boca'); chips(g, 'boca', O.boca);
    tab = 'Roupa';
    g = group('Camisa'); swatches(g, 'camisa', O.cores.camisa);
    chips(g, 'listra', [{ id: 'true', nome: 'Com listra' }, { id: 'false', nome: 'Lisa' }]);
    g = group('Calça, shorts ou saia'); chips(g, 'perna', O.perna); swatches(g, 'corPerna', O.cores.perna);
    g = group('Tênis'); swatches(g, 'tenis', O.cores.tenis);
    showTab('Corpo');
    // trocar o corpo sugere um cabelo (dá para mudar depois)
    body.querySelectorAll<HTMLButtonElement>('[data-key="corpo"]').forEach((b) => b.addEventListener('click', () => {
      const cur = this.avatar.outfit.estiloCabelo;
      if (b.dataset.val === 'mulher' && cur === 'curto') this.setOutfit({ estiloCabelo: 'longo' });
      if (b.dataset.val === 'homem' && cur === 'longo') this.setOutfit({ estiloCabelo: 'curto' });
    }));
    // botões "listra" guardam string: converte para boolean
    body.querySelectorAll<HTMLButtonElement>('[data-key="listra"]').forEach((b) => {
      b.replaceWith(b.cloneNode(true));
    });
    body.querySelectorAll<HTMLButtonElement>('[data-key="listra"]').forEach((b) => {
      b.addEventListener('click', () => { this.sfx.click(); this.setOutfit({ listra: b.dataset.val === 'true' }); });
    });
    this.refreshCustomPanel();
  }
  private refreshCustomPanel() {
    const o = this.avatar.outfit as unknown as Record<string, unknown>;
    $('custom-body').querySelectorAll<HTMLButtonElement>('[data-key]').forEach((b) => {
      b.setAttribute('aria-pressed', String(String(o[b.dataset.key!]) === b.dataset.val));
    });
  }

  // ---------------------------------------------------------------- busca
  openSearch() {
    if (this.mode === 'photo') this.exitPhoto();
    if (this.mode === 'aerial') this.setAerial(false);
    this.openModal('search');
    $<HTMLInputElement>('search-input').value = '';
    this.setAba(this.aba);
  }
  private aba: 'casas' | 'online' | 'amigos' = 'casas';
  private setAba(a: 'casas' | 'online' | 'amigos') {
    this.aba = a;
    document.querySelectorAll<HTMLButtonElement>('#search .tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.aba === a)));
    $('search-input').hidden = a !== 'casas';
    this.renderSearch();
    if (a === 'casas') setTimeout(() => $('search-input').focus(), 30);
  }
  private dist(p: { x: number; z: number }) {
    const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
    return d < 15 ? 'aqui perto' : `a ${Math.round(d / 5) * 5} m`;
  }
  /** nome com o trecho buscado destacado (sem innerHTML) */
  private marca(nome: string, q: string) {
    const span = document.createElement('span'); span.className = 'n';
    const i = q ? nome.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').indexOf(q.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim()) : -1;
    if (i < 0 || !q.trim()) { span.textContent = nome; return span; }
    const L = q.trim().length;
    const mk = document.createElement('mark'); mk.textContent = nome.slice(i, i + L);
    span.append(nome.slice(0, i), mk, nome.slice(i + L));
    return span;
  }
  private item(nome: HTMLElement, meta: string, acoes: [string, () => void, boolean?, boolean?][], onClick?: () => void, online = false) {
    const li = document.createElement('li'); li.setAttribute('role', 'option');
    const info = document.createElement('div'); info.className = 'info';
    if (online) { const d = document.createElement('i'); d.className = 'dot'; nome.prepend(d); }
    const m = document.createElement('span'); m.className = 'm'; m.textContent = meta;
    info.append(nome, m); li.append(info);
    if (acoes.length) {
      const box = document.createElement('div'); box.className = 'acoes';
      for (const [txt, fn, pri, off] of acoes) {
        const b = document.createElement('button'); b.textContent = txt; if (pri) b.className = 'pri'; b.disabled = !!off;
        b.addEventListener('click', (e) => { e.stopPropagation(); this.sfx.click(); fn(); });
        box.append(b);
      }
      li.append(box);
    }
    if (onClick) li.addEventListener('click', onClick);
    $('search-list').appendChild(li);
    return li;
  }
  private secao(t: string) { const li = document.createElement('li'); li.className = 'secao'; li.textContent = t; $('search-list').appendChild(li); }
  irAte(pos: THREE.Vector3) {
    if (!$('search').hidden) this.closeModal('search');
    $('house-card').hidden = true;
    const dest = new THREE.Vector3(pos.x + 1.8, 0, pos.z + 1.8);
    this.travelTo(dest, Math.atan2(pos.x - dest.x, pos.z - dest.z), Math.atan2(dest.x - pos.x, dest.z - pos.z) + 0.4, 0.3, 9, () => this.sfx.chime());
  }
  atualizaContadores() {
    const on = this.online.jogadores().length;
    $('tab-online-n').textContent = on ? String(on) : '';
    const pend = this.online.amigos?.lista.filter((a) => a.status === 'pendente' && !a.enviadoPorMim).length ?? 0;
    for (const id of ['tab-amigos-n', 'find-badge']) { $(id).hidden = !pend; $(id).textContent = String(pend); }
  }
  private renderSearch() {
    const list = $('search-list');
    list.replaceChildren();
    const empty = $('search-empty'); empty.hidden = true;
    this.searchSel = 0;
    this.atualizaContadores();
    const jogadores = this.online.jogadores();
    const am = this.online.amigos;
    if (this.aba === 'online') {
      this.searchResults = [];
      if (!jogadores.length) { empty.hidden = false; empty.textContent = 'Ninguém mais na cidade agora. Chama a galera do Discord!'; return; }
      jogadores.sort((a, b) => Math.hypot(a.pos.x - this.pos.x, a.pos.z - this.pos.z) - Math.hypot(b.pos.x - this.pos.x, b.pos.z - this.pos.z));
      for (const j of jogadores) {
        const amigo = !!(j.uid && am?.ehAmigo(j.uid));
        const acoes: [string, () => void, boolean?, boolean?][] = [['Ir até', () => this.irAte(j.pos), true]];
        if (this.online.logado && j.uid && !amigo) {
          const p = am?.pendente(j.uid);
          acoes.push(p ? [p.enviadoPorMim ? 'Enviado' : 'Aceitar', () => { if (!p.enviadoPorMim) am!.aceitar(p.id); }, false, p.enviadoPorMim] : ['+ Amigo', () => am!.pedir(j.uid!).then(() => this.renderSearch())]);
        }
        const n = document.createElement('span'); n.className = 'n'; n.textContent = j.nome;
        this.item(n, `${this.dist(j.pos)}${amigo ? ' · amigo' : ''}${j.eg.length ? ' · ' + j.eg.map((e) => EMBLEMAS[e].icone).join('') : ''}`, acoes, () => this.irAte(j.pos), true);
      }
      if (!this.online.logado) { empty.hidden = false; empty.textContent = 'Entre com Discord para adicionar amigos.'; }
      return;
    }
    if (this.aba === 'amigos') {
      this.searchResults = [];
      if (!this.online.logado || !am) {
        empty.hidden = false; empty.textContent = 'Entre com Discord para ter amigos na cidade e ver onde eles estão.';
        const n = document.createElement('span'); n.className = 'n'; n.textContent = 'Entrar com Discord';
        this.item(n, 'seu nome do Discord aparece em cima do boneco', [['Entrar', () => this.online.login(), true]]);
        return;
      }
      const onlinePorUid = new Map(jogadores.filter((j) => j.uid).map((j) => [j.uid!, j]));
      const rec = am.lista.filter((a) => a.status === 'pendente' && !a.enviadoPorMim);
      const ok = am.lista.filter((a) => a.status === 'aceito').sort((a, b) => Number(onlinePorUid.has(b.outro)) - Number(onlinePorUid.has(a.outro)));
      const env = am.lista.filter((a) => a.status === 'pendente' && a.enviadoPorMim);
      if (rec.length) { this.secao('Pedidos recebidos'); for (const a of rec) { const n = document.createElement('span'); n.className = 'n'; n.textContent = a.nome; this.item(n, 'quer ser seu amigo', [['Aceitar', () => am.aceitar(a.id), true], ['Recusar', () => am.remover(a.id)]]); } }
      this.secao(`Amigos (${ok.length})`);
      if (!ok.length) { const n = document.createElement('span'); n.className = 'n'; n.textContent = 'Nenhum amigo ainda'; this.item(n, 'na aba Online, toque em "+ Amigo" em alguém', []); }
      for (const a of ok) {
        const j = onlinePorUid.get(a.outro);
        const n = document.createElement('span'); n.className = 'n'; n.textContent = a.nome;
        this.item(n, j ? `online · ${this.dist(j.pos)}` : 'offline', [...(j ? [['Ir até', () => this.irAte(j.pos), true] as [string, () => void, boolean]] : []), ['Desfazer', () => { if (confirm(`Desfazer amizade com ${a.nome}?`)) am.remover(a.id); }]], j ? () => this.irAte(j.pos) : undefined, !!j);
      }
      if (env.length) { this.secao('Pedidos enviados'); for (const a of env) { const n = document.createElement('span'); n.className = 'n'; n.textContent = a.nome; this.item(n, 'aguardando resposta', [['Cancelar', () => am.remover(a.id)]]); } }
      return;
    }
    // casas
    const q = $<HTMLInputElement>('search-input').value;
    this.searchResults = search(this.index, q);
    if (!this.index.length) { empty.hidden = false; empty.textContent = 'Ainda não há casas cadastradas.'; return; }
    if (!this.searchResults.length) { empty.hidden = false; empty.textContent = 'Não achamos esse apelido. Tente parte do nome ou o número da casa.'; return; }
    const onlineNomes = new Map(jogadores.map((j) => [j.nome.toLowerCase(), j]));
    if (!q.trim()) {
      let meu = ''; try { meu = localStorage.getItem('cidade-nome') ?? ''; } catch { /* */ }
      const minha = this.index.find((i) => i.member.displayName.toLowerCase() === (this.online.logado ? this.online.nomeAtual : meu).toLowerCase());
      if (minha) { this.searchResults = [minha.member, ...this.searchResults.filter((m) => m !== minha.member)]; }
      this.secao(minha ? 'Sua casa e todas as casas' : 'Todas as casas · digite para filtrar');
    }
    this.searchResults.forEach((m, i) => {
      const h = this.city.byHouseId.get(m.houseId)!;
      const j = onlineNomes.get(m.displayName.toLowerCase());
      const acoes: [string, () => void, boolean?][] = j ? [['Ir até a pessoa', () => this.irAte(j.pos)]] : [];
      const li = this.item(this.marca(m.displayName, q), `${houseNumber(m)} · ${h.sectorName} · ${this.dist(h.center)}`, acoes, () => this.selectHouse(m.houseId), !!j);
      li.setAttribute('aria-selected', String(i === 0));
      li.dataset.casa = m.houseId;
    });
  }
  private moveSel(d: number) {
    const items = $('search-list').querySelectorAll('li[data-casa]');
    if (!items.length) return;
    this.searchSel = (this.searchSel + d + items.length) % items.length;
    [...items].forEach((el, i) => el.setAttribute('aria-selected', String(i === this.searchSel)));
    (items[this.searchSel] as HTMLElement).scrollIntoView({ block: 'nearest' });
  }

  selectHouse(houseId: string) {
    const h = this.city.byHouseId.get(houseId);
    if (!h) return;
    if (!$('search').hidden) this.closeModal('search');
    $('house-card').hidden = true;
    this.lastHouse = h;
    const yaw = Math.atan2(h.front.x, h.front.z) + 0.38;
    const portrait = innerWidth / innerHeight < 0.8;
    this.travelTo(h.sidewalk, Math.atan2(-h.front.x, -h.front.z), yaw, portrait ? 0.42 : 0.3, portrait ? 13 : 10, () => {
      this.showHouse(h);
      this.sfx.chime();
    });
  }

  private showHouse(h: HouseInfo) {
    $('house-meta').textContent = `${houseNumber(h.member)} · ${h.sectorName}`;
    $('house-name').textContent = h.member.displayName;
    $('house-type').textContent = h.archetypeName;
    $('house-card').hidden = false;
    this.halo.position.set(h.sidewalk.x - h.front.x * 1.6, 0.25, h.sidewalk.z - h.front.z * 1.6);
    this.halo.visible = true;
    this.markerTime = 14;
    this.drawMarker(h.member.displayName);
    this.marker.position.set(h.center.x - h.front.x * 1.0, h.roofTop + 2.2, h.center.z - h.front.z * 1.0);
    this.marker.visible = true;
    this.avatar.wave();
  }

  private drawMarker(name: string) {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 220;
    const g = c.getContext('2d')!;
    const fam = 'Sora, "Segoe UI", system-ui, "Segoe UI Emoji", sans-serif';
    let size = 84;
    g.font = `700 ${size}px ${fam}`;
    while (g.measureText(name).width > 900 && size > 40) { size -= 4; g.font = `700 ${size}px ${fam}`; }
    const w = Math.min(980, g.measureText(name).width + 90);
    g.fillStyle = '#a3e635';
    g.beginPath(); g.roundRect((1024 - w) / 2, 20, w, 150, 75); g.fill();
    g.beginPath(); g.moveTo(492, 168); g.lineTo(532, 168); g.lineTo(512, 205); g.fill();
    g.fillStyle = '#18230c'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(name, 512, 98, 920);
    const old = this.marker.material.map;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    this.marker.material.map = t; this.marker.material.needsUpdate = true;
    old?.dispose();
    const s = innerWidth / innerHeight < 0.8 ? 0.72 : 1;
    this.marker.scale.set(7 * s, 1.5 * s, 1);
  }

  goPlaza() {
    $('house-card').hidden = true;
    if (this.mode === 'photo') this.exitPhoto();
    if (this.mode === 'aerial') this.setAerial(false);
    this.travelTo(SPAWN, Math.PI, 0, 0.28, 9, () => {});
  }

  /** voo de câmera até a vista final; o jogador é teleportado (viagem rápida) */
  private travelTo(dest: THREE.Vector3, rotY: number, yaw: number, pitch: number, dist: number, done: () => void) {
    if (this.mode === 'aerial') this.setAerial(false);
    this.input.reset();
    this.speed = 0;
    const target = dest.clone().setY(groundHeight(dest.x, dest.z) + 1.5);
    const p1 = target.clone().add(new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist));
    const finish = () => {
      this.pos.copy(dest); this.pos.y = groundHeight(dest.x, dest.z);
      this.rotY = rotY; this.cam.yaw = yaw; this.cam.pitch = pitch; this.cam.dist = dist;
      this.cam.target.copy(target);
      this.camera.position.copy(p1);
      this.mode = 'play';
      $('skip-hint').hidden = true;
      done();
    };
    if (this.reduced) { finish(); return; }
    const d = this.camera.position.distanceTo(p1);
    this.fly = { t: 0, dur: Math.min(2.4, 1.5 + d / 300), p0: this.camera.position.clone(), l0: this.lookAt.clone(), p1, l1: target, done: finish };
    this.mode = 'fly';
    $('skip-hint').hidden = false;
  }
  private skipFly() { if (this.fly) { const f = this.fly; this.fly = null; f.done(); } }

  // ---------------------------------------------------------------- presente
  nearGift() { return Math.hypot(this.pos.x - GIFT_POS.x, this.pos.z - GIFT_POS.z) < 3.8; }
  action() {
    if (this.mode !== 'play' || this.modal) return;
    if (this.nearGift()) this.celebrate(!this.city.plaza.giftOpen);
  }
  private celebrate(firstOpen: boolean) {
    // corta tudo que estava sendo segurado: o boneco não sai andando sozinho
    this.input.reset();
    this.speed = 0;
    if (firstOpen && this.mode !== 'cinema') this.input.enabled = false; // volta ao fechar a mensagem
    this.city.plaza.openGift();
    this.celebration.start();
    this.sfx.fanfare();
    this.messageTimer = firstOpen && this.mode !== 'cinema' ? 2.8 : -1;
  }

  // ---------------------------------------------------------------- modos
  private toggleAerial() { this.setAerial(this.mode !== 'aerial'); }
  private setAerial(on: boolean) {
    if (on && this.mode === 'play') {
      this.mode = 'aerial';
      this.aerialFocus.copy(this.pos);
      $('aerial-hint').hidden = false;
      $('house-card').hidden = true;
    } else if (!on && this.mode === 'aerial') {
      this.mode = 'play';
      $('aerial-hint').hidden = true;
    }
  }
  private enterPhoto() {
    if (this.mode === 'aerial') this.setAerial(false);
    if (this.mode !== 'play') return;
    this.mode = 'photo';
    document.body.classList.add('hide-ui');
    $('photo-bar').hidden = false;
    $('settings').hidden = $('help').hidden = true;
  }
  private exitPhoto() {
    if (this.mode !== 'photo') return;
    this.mode = 'play';
    document.body.classList.remove('hide-ui');
    $('photo-bar').hidden = true;
  }
  private savePhoto() {
    try {
      this.renderer.render(this.scene, this.camera);
      this.canvas.toBlob((blob) => {
        if (!blob) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'cidade-dos-mil.png';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }, 'image/png');
    } catch {
      $('photo-save').textContent = 'Use o print do sistema';
    }
  }

  toggleCinema() {
    if (this.mode === 'cinema') {
      this.mode = 'play';
      this.shot = null;
      this.orbit.enabled = false;
      document.body.classList.remove('hide-ui', 'cine-hidden');
      $('cinema').hidden = true;
      $('guide916').hidden = true;
      $<HTMLInputElement>('cine-guide').checked = false;
      this.setSigns($<HTMLInputElement>('opt-signs').checked);
      this.input.enabled = !this.modal;
      // devolve a câmera ao avatar
      this.cam.target.set(this.pos.x, this.pos.y + 1.5, this.pos.z);
      return;
    }
    if (this.mode === 'fly') this.skipFly();
    if (this.mode === 'photo') this.exitPhoto();
    if (this.mode === 'aerial') this.setAerial(false);
    for (const id of ['search', 'settings', 'help', 'welcome', 'message', 'custom']) $(id).hidden = true;
    this.modal = false;
    this.mode = 'cinema';
    this.input.enabled = false;
    document.body.classList.add('hide-ui');
    $('cinema').hidden = false;
  }

  private cineFree() {
    this.shot = null;
    this.orbit.target.copy(this.lookAt);
    this.orbit.enabled = true;
    document.querySelectorAll('[data-shot]').forEach((b) => b.classList.remove('on'));
  }

  playShot(name: string): void {
    if (this.mode !== 'cinema') this.toggleCinema();
    this.orbit.enabled = false;
    document.querySelectorAll<HTMLElement>('[data-shot]').forEach((b) => b.classList.toggle('on', b.dataset.shot === name));
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const H = this.city.half;
    let dur = 9;
    let f: (u: number) => [THREE.Vector3, THREE.Vector3];
    if (name === 'casa_close') {
      const h = this.lastHouse ?? this.city.houses[0];
      if (!h) return this.playShot('praca_revelacao');
      // avatar na entrada, de frente para a câmera
      const door = h.center.clone().addScaledVector(h.front, 5.1);
      this.pos.set(door.x, groundHeight(door.x, door.z), door.z);
      this.rotY = Math.atan2(h.front.x, h.front.z) + 0.5;
      this.avatar.wave();
      const side = new THREE.Vector3(h.front.z, 0, -h.front.x);
      const look = h.sign.clone().lerp(door, 0.45).setY(1.6);
      f = (u) => [look.clone().addScaledVector(h.front, 7.5).addScaledVector(side, -4.5 + u * 9).setY(2.0 + u * 0.4), look.clone().addScaledVector(side, -0.6 + u * 1.2)];
      dur = 8;
    } else if (name === 'voo_bairro') {
      const z0 = Math.max(70, H * 0.5);
      f = (u) => { const x = -H * 0.55 + u * H * 1.1; return [V(x, 30 - u * 4, z0), V(x + 18, 2, z0 + 46)]; };
      dur = 11;
    } else if (name === 'praca_revelacao') {
      f = (u) => [V(Math.sin(u * 0.5) * 3, 3.2 + u * 3.2, 33 - u * 15), V(0, 3.4, -6)];
      dur = 10;
    } else {
      this.celebrate(false);
      f = (u) => { const a = -0.5 + u * 1.0; return [V(Math.sin(a) * 36, 15 + Math.sin(u * Math.PI) * 2, Math.cos(a) * 36 + 2), V(0, 8, -6)]; };
      dur = 14;
    }
    this.shot = { name, t: 0, dur, f };
  }

  private setSigns(v: boolean) {
    this.labels.visible = v;
    this.labels.update(0, this.lookAt, true);
  }
  private setReduced(v: boolean) {
    this.reduced = v;
    this.celebration.reduced = v;
    this.city.plaza.setReducedMotion(v);
  }
  applyQuality(q: Quality) {
    this.quality = q;
    const dpr = q === 'low' ? 1 : q === 'medium' ? Math.min(devicePixelRatio, 1.5) : Math.min(devicePixelRatio, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = q !== 'low';
    const sun = this.sky.sun;
    const size = q === 'high' ? 2048 : 1024;
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      sun.shadow.map?.dispose();
      (sun.shadow as unknown as { map: null }).map = null;
    }
    this.sky.setShadowSize(q === 'high' ? 75 : 50);
    const fog = this.scene.fog as THREE.Fog;
    fog.near = q === 'low' ? 90 : 140;
    fog.far = q === 'low' ? 300 : 520;
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material; if (m && !Array.isArray(m)) m.needsUpdate = true; });
    $<HTMLSelectElement>('opt-quality').value = q;
    this.resize();
  }

  private resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.8 ? 68 : 55;
    this.camera.updateProjectionMatrix();
  }

  private resetPlayer() {
    this.pos.copy(SPAWN);
    this.rotY = Math.PI;
    this.cam.yaw = 0; this.cam.pitch = 0.28; this.cam.dist = 9;
    this.cam.target.set(SPAWN.x, 1.7, SPAWN.z);
    this.camera.position.set(0, 1.7 + Math.sin(0.28) * 9, SPAWN.z + Math.cos(0.28) * 9);
    this.lookAt.copy(this.cam.target);
  }

  // ---------------------------------------------------------------- loop
  private frame() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;
    this.measure(dt);

    const look = this.input.consumeLook();
    const zoom = this.input.consumeZoom();

    if (this.mode === 'play' || this.mode === 'photo') {
      this.cam.yaw -= look.dx * 0.0055;
      this.cam.pitch = THREE.MathUtils.clamp(this.cam.pitch + look.dy * 0.004, 0.05, 1.25);
      this.cam.dist = THREE.MathUtils.clamp(this.cam.dist + zoom * 0.8, 3.5, 16);
      const ax = this.input.axis();
      const moving = this.mode === 'play' && (ax.x !== 0 || ax.y !== 0);
      const targetSpeed = moving ? (ax.run ? RUN : WALK) * Math.min(1, Math.hypot(ax.x, ax.y)) : 0;
      this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 10);
      if (moving) {
        const fx = -Math.sin(this.cam.yaw), fz = -Math.cos(this.cam.yaw);
        const rx = Math.cos(this.cam.yaw), rz = -Math.sin(this.cam.yaw);
        let dx = fx * ax.y + rx * ax.x, dz = fz * ax.y + rz * ax.x;
        const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m;
        const want = Math.atan2(dx, dz);
        let diff = want - this.rotY;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        this.rotY += diff * Math.min(1, dt * 12);
        const nx = this.pos.x + dx * this.speed * dt, nz = this.pos.z + dz * this.speed * dt;
        const [px, pz] = this.city.collision.resolve(nx, nz, RADIUS);
        this.pos.x = px; this.pos.z = pz;
      }
      this.traffic.pushOut(this.pos, RADIUS);
      if (this.mode === 'play' && this.input.consumeJump() && this.jumpY === 0) { this.jumpV = 5.2; this.sfx.click(); }
      if (this.jumpY > 0 || this.jumpV > 0) {
        this.jumpV -= 15 * dt;
        this.jumpY = Math.max(0, this.jumpY + this.jumpV * dt);
        if (this.jumpY === 0) this.jumpV = 0;
      }
      const fora = Math.max(Math.abs(this.pos.x), Math.abs(this.pos.z)) > this.city.half + 0.5;
      const gy = fora ? -0.05 : groundHeight(this.pos.x, this.pos.z);
      this.pos.y += (gy - this.pos.y) * Math.min(1, dt * 14);
      this.cam.target.lerp(new THREE.Vector3(this.pos.x, this.pos.y + 1.5, this.pos.z), Math.min(1, dt * 10));
      this.placeRigCamera();
    } else if (this.mode === 'aerial') {
      this.cam.yaw -= look.dx * 0.004;
      const ax = this.input.axis();
      const sp = 55 * dt * (ax.run ? 1.8 : 1);
      const fx = -Math.sin(this.cam.yaw), fz = -Math.cos(this.cam.yaw);
      const rx = Math.cos(this.cam.yaw), rz = -Math.sin(this.cam.yaw);
      this.aerialFocus.x = THREE.MathUtils.clamp(this.aerialFocus.x + (fx * ax.y + rx * ax.x) * sp, -this.city.half, this.city.half);
      this.aerialFocus.z = THREE.MathUtils.clamp(this.aerialFocus.z + (fz * ax.y + rz * ax.x) * sp, -this.city.half, this.city.half);
      const pitch = 0.95, dist = 95;
      const want = this.aerialFocus.clone().add(new THREE.Vector3(Math.sin(this.cam.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(this.cam.yaw) * Math.cos(pitch)).multiplyScalar(dist));
      this.camera.position.lerp(want, Math.min(1, dt * 3));
      this.lookAt.lerp(this.aerialFocus, Math.min(1, dt * 3));
      this.camera.lookAt(this.lookAt);
      this.speed = 0;
    } else if (this.mode === 'fly' && this.fly) {
      const f = this.fly;
      f.t += dt;
      const u = ease(Math.min(1, f.t / f.dur));
      const arc = Math.sin(u * Math.PI) * Math.min(40, f.p0.distanceTo(f.p1) * 0.25);
      this.camera.position.lerpVectors(f.p0, f.p1, u).y += arc;
      this.lookAt.lerpVectors(f.l0, f.l1, u);
      this.camera.lookAt(this.lookAt);
      if (f.t >= f.dur) { this.fly = null; f.done(); }
      this.speed = 0;
    } else if (this.mode === 'cinema') {
      if (this.shot) {
        this.shot.t = Math.min(this.shot.dur, this.shot.t + dt * this.cineSpeed);
        const u = THREE.MathUtils.smoothstep(this.shot.t / this.shot.dur, 0, 1);
        const [p, l] = this.shot.f(u);
        this.camera.position.copy(p);
        this.lookAt.copy(l);
        this.camera.lookAt(l);
      } else if (this.orbit.enabled) {
        this.orbit.update();
        this.lookAt.copy(this.orbit.target);
      }
      this.speed = 0;
    }

    this.avatar.root.position.copy(this.pos);
    this.avatar.root.position.y += this.jumpY;
    this.avatar.root.rotation.y = this.rotY;
    this.avatar.animate(dt, this.speed, t, this.jumpY > 0.02);
    this.eggs.update(dt, t);
    this.online.update(dt, t, this.avatar.root.position, this.rotY, this.speed);
    const egg = this.mode === 'play' ? this.eggs.near(this.pos) : null;
    if (egg && egg.id !== this.eggAtual) {
      let achados: string[] = []; try { achados = JSON.parse(localStorage.getItem('cidade-eggs') ?? '[]'); } catch { /* */ }
      if (!achados.includes(egg.id)) achados.push(egg.id);
      try { localStorage.setItem('cidade-eggs', JSON.stringify(achados)); } catch { /* */ }
      const novo = !this.online.emblemas.includes(egg.id);
      this.online.setEmblemas([...achados, ...this.online.emblemas]);
      this.toast(`${egg.titulo} · easter egg ${this.online.emblemas.length}/${this.eggs.eggs.length}`, novo ? `${egg.texto}  Emblema ${EMBLEMAS[egg.id].icone} ${EMBLEMAS[egg.id].nome} desbloqueado!` : egg.texto);
      this.sfx.click();
    }
    this.eggAtual = egg?.id ?? '';
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) $('toast').hidden = true; }

    // ação contextual e botão de repetir
    const near = this.mode === 'play' && !this.modal && this.nearGift();
    const btn = $('btn-action');
    if (near) {
      const label = this.city.plaza.giftOpen ? 'Repetir festa' : 'Abrir presente';
      const text = this.input.touchMode ? label : `${label}  ·  E`;
      if (btn.textContent !== text) btn.textContent = text;
    }
    btn.hidden = !near || this.celebration.active;
    $('btn-replay').hidden = !(this.mode === 'play' && !this.modal && this.city.plaza.giftOpen && !this.celebration.active && !near && Math.hypot(this.pos.x, this.pos.z) < 40);

    if (this.messageTimer > 0) {
      this.messageTimer -= dt;
      if (this.messageTimer <= 0 && this.mode !== 'cinema') this.openModal('message');
    }
    if (this.markerTime > 0) {
      this.markerTime -= dt;
      const pulse = this.reduced ? 1 : 1 + Math.sin(t * 4) * 0.08;
      this.halo.scale.setScalar(pulse);
      (this.halo.material as THREE.MeshBasicMaterial).opacity = Math.min(1, this.markerTime / 2) * 0.85;
      this.marker.material.opacity = Math.min(1, this.markerTime / 2);
      if (this.markerTime <= 0) { this.halo.visible = false; this.marker.visible = false; }
      else this.marker.visible = this.mode !== 'cinema';
    }

    const focus = this.mode === 'play' || this.mode === 'photo' ? this.pos : this.lookAt;
    this.labels.update(dt, focus);
    this.sky.update(dt, this.mode === 'aerial' ? this.aerialFocus : focus);
    this.city.plaza.update(t, dt);
    this.traffic.update(dt, this.pos);
    this.celebration.update(dt);
    this.renderer.render(this.scene, this.camera);
  }

  /** câmera em terceira pessoa com recuo quando bate em uma casa */
  private placeRigCamera() {
    const { yaw, pitch } = this.cam;
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    let d = this.cam.dist;
    for (let s = 0.8; s <= this.cam.dist; s += 0.4) {
      const p = this.cam.target.clone().addScaledVector(dir, s);
      if (this.city.collision.solidAt(p.x, p.y, p.z, 0.3)) { d = Math.max(1.6, s - 0.5); break; }
    }
    const want = this.cam.target.clone().addScaledVector(dir, d);
    if (this.snapCam) { this.camera.position.copy(want); this.snapCam = false; }
    else this.camera.position.lerp(want, 0.35);
    this.lookAt.copy(this.cam.target);
    this.lookAt.y -= this.lookDrop;
    this.camera.lookAt(this.lookAt);
  }

  private measure(dt: number) {
    const f = this.fps;
    f.frames++; f.time += dt;
    if (f.time >= 1) {
      f.value = f.frames / f.time;
      f.frames = 0; f.time = 0;
      // redução automática: 4 s seguidos abaixo de 28 fps baixa um nível (uma vez)
      if (f.value < 28) f.low++; else f.low = 0;
      if (f.low >= 4 && !f.downgraded && this.quality !== 'low' && this.mode !== 'cinema') {
        f.downgraded = true;
        this.applyQuality(this.quality === 'high' ? 'medium' : 'low');
      }
    }
  }
}

const OUTFIT_KEY = 'cidade-dos-mil:boneco';
function loadOutfit(): Outfit {
  try {
    const raw = JSON.parse(localStorage.getItem(OUTFIT_KEY) ?? 'null');
    if (raw && typeof raw === 'object') {
      const o: Outfit = { ...DEFAULT_OUTFIT };
      for (const k of Object.keys(DEFAULT_OUTFIT) as (keyof Outfit)[]) {
        if (typeof raw[k] === typeof DEFAULT_OUTFIT[k]) (o as unknown as Record<string, unknown>)[k] = raw[k];
      }
      return o;
    }
  } catch { /* ignora */ }
  return { ...DEFAULT_OUTFIT };
}
