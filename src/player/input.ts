/** Teclado, mouse e toque (joystick virtual à esquerda, arrasto à direita para a câmera). */
export class Input {
  keys = new Set<string>();
  move = { x: 0, y: 0 };
  look = { dx: 0, dy: 0 };
  zoom = 0;
  jumpQueued = false;
  enabled = true;
  onAction: (() => void) | null = null;
  touchMode = matchMedia('(pointer: coarse)').matches;
  private joyId: number | null = null;
  private lookId: number | null = null;
  private joyOrigin = { x: 0, y: 0 };
  private last = new Map<number, { x: number; y: number }>();
  private joyEl: HTMLElement; private knobEl: HTMLElement;

  constructor(el: HTMLElement) {
    this.joyEl = document.getElementById('joy')!;
    this.knobEl = document.getElementById('joy-knob')!;
    addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.closest?.('input, textarea')) return;
      // repetição automática do teclado não conta: depois de um corte, só anda com um toque novo
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'KeyE' && this.enabled) this.onAction?.();
      if (e.code === 'Space' && this.enabled) { e.preventDefault(); this.jumpQueued = true; }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.reset());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.reset(); });
    el.addEventListener('pointerdown', (e) => this.down(e));
    addEventListener('pointermove', (e) => this.moveP(e));
    addEventListener('pointerup', (e) => this.up(e));
    addEventListener('pointercancel', (e) => this.up(e));
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom += Math.sign(e.deltaY); }, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private down(e: PointerEvent) {
    if (e.pointerType === 'touch') this.touchMode = true;
    if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.45 && this.joyId === null) {
      this.joyId = e.pointerId;
      this.joyOrigin = { x: e.clientX, y: e.clientY };
      this.joyEl.style.left = e.clientX + 'px'; this.joyEl.style.top = e.clientY + 'px';
      this.joyEl.classList.add('on');
    } else if (this.lookId === null) {
      this.lookId = e.pointerId;
    }
    this.last.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  private moveP(e: PointerEvent) {
    const prev = this.last.get(e.pointerId);
    if (!prev) return;
    if (e.pointerId === this.joyId) {
      const R = 52;
      let dx = e.clientX - this.joyOrigin.x, dy = e.clientY - this.joyOrigin.y;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      this.knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
      this.move.x = dx / R; this.move.y = -dy / R;
    } else if (e.pointerId === this.lookId) {
      this.look.dx += e.clientX - prev.x;
      this.look.dy += e.clientY - prev.y;
    }
    this.last.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  private up(e: PointerEvent) {
    if (e.pointerId === this.joyId) {
      this.joyId = null; this.move.x = this.move.y = 0;
      this.knobEl.style.transform = ''; this.joyEl.classList.remove('on');
    }
    if (e.pointerId === this.lookId) this.lookId = null;
    this.last.delete(e.pointerId);
  }

  /** vetor de movimento (-1..1) já normalizado: diagonal não é mais rápida */
  axis(): { x: number; y: number; run: boolean } {
    if (!this.enabled) return { x: 0, y: 0, run: false };
    const k = this.keys;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    x += this.move.x; y += this.move.y;
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    const joyRun = Math.hypot(this.move.x, this.move.y) > 0.92;
    return { x, y, run: k.has('ShiftLeft') || k.has('ShiftRight') || joyRun };
  }

  /** corta todos os comandos (teclas seguradas, joystick, arrasto). Só volta com um toque novo. */
  reset() {
    this.keys.clear();
    this.move.x = this.move.y = 0;
    this.look.dx = this.look.dy = 0;
    this.zoom = 0;
    this.jumpQueued = false;
    this.joyId = null; this.lookId = null;
    this.last.clear();
    this.knobEl.style.transform = ''; this.joyEl.classList.remove('on');
  }

  jump() { if (this.enabled) this.jumpQueued = true; }
  consumeJump() { const j = this.jumpQueued; this.jumpQueued = false; return j; }

  consumeLook() { const l = { ...this.look }; this.look.dx = this.look.dy = 0; return l; }
  consumeZoom() { const z = this.zoom; this.zoom = 0; return z; }
}
