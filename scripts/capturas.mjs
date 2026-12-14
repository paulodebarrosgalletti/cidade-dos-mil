// Captura telas reais do jogo rodando no navegador (Playwright + Chromium).
// Uso: node scripts/capturas.mjs [url] [pastaSaida]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://127.0.0.1:4173/';
const out = process.argv[3] ?? 'docs/capturas';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];

async function session(name, viewport, steps, opts = {}) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, hasTouch: !!opts.touch, isMobile: !!opts.touch });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${name}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${name}] ${e.message}`));
  const t0 = Date.now();
  await page.goto(url);
  await page.waitForFunction(() => document.getElementById('loading')?.hidden === true, null, { timeout: 120000 });
  console.log(`${name}: carregou em ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  await page.waitForTimeout(1500);
  await steps(page);
  await page.close();
}

const shot = (page, file) => page.screenshot({ path: `${out}/${file}.png` }).then(() => console.log('  ', file));
const game = (page, fn, arg) => page.evaluate(fn, arg);

await session('desktop', { width: 1600, height: 900 }, async (page) => {
  await shot(page, 'desktop-01-boas-vindas');
  await page.click('#btn-explore');
  await page.waitForTimeout(800);
  await shot(page, 'desktop-02-praca');
  // anda até o presente
  await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW');
  const andou = await game(page, () => window.__cidade.pos.z);
  console.log('  posição z após W (início 15):', andou.toFixed(2));
  await game(page, () => window.__cidade.pos.set(0, 0.22, 5.2));
  await page.waitForTimeout(1500);
  await shot(page, 'desktop-03-perto-do-presente');
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(3000);
  await shot(page, 'desktop-04-festa');
  await page.waitForSelector('#message:not([hidden])', { timeout: 120000 });
  await page.waitForTimeout(500);
  await shot(page, 'desktop-05-mensagem');
  await page.click('#msg-close');
  // busca
  await page.click('#btn-find');
  await page.fill('#search-input', 'sousa');
  await page.waitForTimeout(300);
  await shot(page, 'desktop-06-busca');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__cidade.mode === 'play', null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  await shot(page, 'desktop-07-casa-encontrada');
  // vista aérea
  await page.click('#house-close');
  await page.keyboard.press('KeyV');
  await page.waitForTimeout(2500);
  await shot(page, 'desktop-08-vista-aerea');
  await page.keyboard.press('KeyV');
  const fps = await game(page, () => Math.round(window.__cidade.fps.value));
  console.log('  fps (swiftshader, sem GPU):', fps);
  // cinema
  await page.keyboard.press('F8');
  for (const [k, wait, file] of [['Digit1', 5000, 'cine-1-casa_close'], ['Digit2', 6000, 'cine-2-voo_bairro'], ['Digit3', 6000, 'cine-3-praca_revelacao'], ['Digit4', 4000, 'cine-4-festa_final']]) {
    await page.keyboard.press(k);
    await page.waitForTimeout(wait);
    await page.keyboard.press('KeyH');
    await shot(page, 'desktop-' + file);
    await page.keyboard.press('KeyH');
  }
});

await session('mobile', { width: 390, height: 844 }, async (page) => {
  await shot(page, 'mobile-01-boas-vindas');
  await page.click('#btn-explore');
  await page.waitForTimeout(800);
  await shot(page, 'mobile-02-praca');
  await page.click('#btn-find');
  await page.fill('#search-input', 'a');
  await page.waitForTimeout(300);
  await shot(page, 'mobile-03-busca');
  await page.locator('#search-list li').nth(3).click();
  await page.waitForFunction(() => window.__cidade.mode === 'play', null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  await shot(page, 'mobile-04-casa');
}, { touch: true });

await browser.close();
console.log(errors.length ? 'ERROS:\n' + errors.join('\n') : 'Sem erros no console.');
