import '@fontsource/sora/600.css';
import '@fontsource/sora/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import './styles/main.css';
import { Game } from './game/game';
import { loadMembers } from './data/members';

const bar = document.getElementById('load-bar')!;
const msg = document.getElementById('load-msg')!;
const progress = (p: number, m: string) => { bar.style.width = Math.round(p * 100) + '%'; msg.textContent = m; };

function fail(message: string) {
  document.getElementById('load-error')!.hidden = false;
  document.getElementById('load-error-msg')!.textContent = message;
  msg.textContent = '';
}

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

async function boot() {
  if (!hasWebGL()) {
    fail('Seu navegador ou aparelho não suporta WebGL, necessário para mostrar a cidade em 3D. Tente atualizar o navegador ou abrir em outro dispositivo.');
    return;
  }
  try {
    progress(0.02, 'Carregando fontes');
    await Promise.race([
      Promise.all([document.fonts.load('700 64px Sora'), document.fonts.load('600 26px Inter')]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
    progress(0.06, 'Lendo a lista de moradores');
    const data = await loadMembers();
    if (data.warnings.length) console.warn('Avisos na lista de membros:', data.warnings);
    const game = new Game(document.getElementById('scene') as HTMLCanvasElement, data);
    await game.init(progress);
    (window as unknown as { __cidade: Game }).__cidade = game;
    game.start();
    document.getElementById('loading')!.hidden = true;
  } catch (e) {
    console.error(e);
    fail(e instanceof Error ? e.message : 'Algo deu errado ao montar a cidade.');
  }
}
boot();

// versão nova publicada: recarrega quem estiver com a antiga aberta (confere a cada 2 min)
{
  const atual = (document.querySelector('script[type=module][src*="assets/"]') as HTMLScriptElement | null)?.src ?? '';
  setInterval(async () => {
    try {
      const html = await (await fetch('./?v=' + Date.now(), { cache: 'no-store' })).text();
      const m = html.match(/src="([^"]*assets\/[^"]+\.js)"/);
      if (m && atual && !atual.endsWith(m[1].replace(/^\.\//, ''))) location.reload();
    } catch { /* offline */ }
  }, 120000);
}
