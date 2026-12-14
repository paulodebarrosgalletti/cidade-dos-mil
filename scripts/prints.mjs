// Prints em 4K para thumbnail/divulgação. Uso: node scripts/prints.mjs [url] [pasta]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const url = process.argv[2] ?? 'http://127.0.0.1:4173/';
const out = process.argv[3] ?? 'docs/prints';
const nome = process.argv[4] ?? 'PH';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: false, args: ['--ignore-gpu-blocklist', '--start-maximized'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
await page.goto(url);
await page.waitForFunction(() => document.getElementById('loading')?.hidden === true, null, { timeout: 120000 });
await page.click('#btn-explore');
await page.waitForTimeout(1500);
const G = (fn, a) => page.evaluate(fn, a);
// câmera fixa: entra no modo cinema e troca o plano por um estático
const cam = (p, l) => G(([p, l]) => {
  const g = window.__cidade; const V = g.camera.position.constructor;
  if (g.mode !== 'cinema') g.toggleCinema();
  g.shot = { name: 'print', t: 0, dur: 1e9, f: () => [new V(...p), new V(...l)] };
  document.body.classList.add('cine-hidden');
}, [p, l]);
const shot = async (f) => { await page.waitForTimeout(1800); await page.screenshot({ path: `${out}/${f}.png` }); console.log(f); };
const sair = () => G(() => { const g = window.__cidade; if (g.mode === 'cinema') g.toggleCinema(); document.body.classList.remove('cine-hidden'); });

await cam([70, 55, 105], [0, 0, 5]); await shot('01-vista-aerea');
await cam([30.5, 2.6, 118], [27, 2.2, 40]); await shot('03-rua-casas');
await cam([0, 4.5, 24], [0, 6, -14]); await shot('04-praca-monumento');

// casa: busca um nome e vai até ela
await sair();
await page.click('#btn-find'); await page.fill('#search-input', nome); await page.waitForTimeout(300); await page.keyboard.press('Enter');
await page.waitForFunction(() => window.__cidade.mode === 'play', null, { timeout: 120000 });
await page.waitForTimeout(2500);
const info = await G(() => { const g = window.__cidade; const s = g.lastHouse.sign; return { s: [s.x, s.y, s.z], p: [g.pos.x, g.pos.y, g.pos.z] }; });
console.log(info);
await G(() => { document.getElementById('house-close')?.click(); });
const [sx, , sz] = info.s, [px, , pz] = info.p;
let dx = px - sx, dz = pz - sz; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
await cam([sx + dx * 10 + dz * 4, 3.2, sz + dz * 10 - dx * 4], [sx - dx * 5, 2.6, sz - dz * 5]); await shot('02-casa-placa');
await G((a) => { window.__cidade.rotY = a; }, Math.atan2(dx, dz)); await cam([px + dx * 5.5 - dz * 2, 2.0, pz + dz * 5.5 + dx * 2], [px - dx * 4, 2.2, pz - dz * 4]); await shot('06-personagem-casa');

// presente + fogos
await sair();
await G(() => window.__cidade.pos.set(0, 0.22, 5.2)); await page.waitForTimeout(800);
await page.keyboard.press('KeyE'); await page.waitForTimeout(1200);
await cam([9, 1.8, 17], [0, 9, -6]); await page.waitForTimeout(1500); await shot('05-presente-fogos');
await browser.close();
