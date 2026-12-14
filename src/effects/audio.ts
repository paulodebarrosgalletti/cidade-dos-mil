/** Sons sintetizados com WebAudio (sem arquivos, sem música comercial). Só toca após interação. */
export class Sfx {
  private ctx: AudioContext | null = null;
  enabled = true;

  private get ac(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      try { this.ctx = new AudioContext(); } catch { return null; }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.12, pan = 0) {
    const ac = this.ac; if (!ac) return;
    const t0 = ac.currentTime + start;
    const o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    p.pan.value = pan;
    o.connect(g).connect(p).connect(ac.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  click() { this.tone(880, 0, 0.08, 'triangle', 0.05); }
  chime() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, i * 0.09, 0.6, 'triangle', 0.08)); }

  /** acorde alegre de "parabéns" ao abrir o presente */
  fanfare() {
    const notes = [392, 392, 440, 392, 523.25, 493.88];
    const times = [0, 0.18, 0.36, 0.72, 1.08, 1.44];
    notes.forEach((f, i) => { this.tone(f, times[i], 0.42, 'triangle', 0.09); this.tone(f * 2, times[i], 0.3, 'sine', 0.03); });
    [261.63, 329.63, 392].forEach((f) => this.tone(f, 1.44, 1.6, 'sine', 0.05));
  }

  /** estouro suave de fogo (ruído filtrado), sem estalo alto */
  pop(pan = 0) {
    const ac = this.ac; if (!ac) return;
    const len = Math.floor(ac.sampleRate * 0.6);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = ac.createBufferSource(); src.buffer = buf;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const g = ac.createGain(); g.gain.value = 0.18;
    const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
    src.connect(f).connect(g).connect(p).connect(ac.destination);
    src.start();
    // brilho de faíscas
    for (let i = 0; i < 5; i++) this.tone(2000 + Math.random() * 1600, 0.15 + i * 0.07, 0.12, 'sine', 0.012, pan);
  }
}
