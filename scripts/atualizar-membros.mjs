// Atualiza public/data/membros.json a partir de um .txt (um apelido por linha).
// Preserva houseId/lotIndex de quem já tinha casa; novos entram no fim; quem saiu
// é removido sem renumerar ninguém. Uso: node scripts/atualizar-membros.mjs ../coleta/membros.txt
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const destino = resolve(raiz, 'public/data/membros.json');
const origem = process.argv[2];
if (!origem) { console.error('Informe o arquivo .txt com os apelidos.'); process.exit(1); }

const nomes = readFileSync(origem, 'utf8').split(/\r?\n/).map((s) => s.normalize('NFC').trim()).filter(Boolean);
const antigo = existsSync(destino) ? JSON.parse(readFileSync(destino, 'utf8')) : { version: 1, members: [] };
let nextHouse = antigo.nextHouse ?? antigo.members.reduce((m, x) => Math.max(m, Number(x.houseId.slice(5))), 0) + 1;
let nextLot = antigo.nextLot ?? antigo.members.reduce((m, x) => Math.max(m, x.lotIndex + 1), 0);

// fila de casas existentes por apelido (apelidos repetidos = casas diferentes)
const porNome = new Map();
for (const m of [...antigo.members].sort((a, b) => a.lotIndex - b.lotIndex)) {
  if (!porNome.has(m.displayName)) porNome.set(m.displayName, []);
  porNome.get(m.displayName).push(m);
}

// ordem determinística dos novos (embaralha por hash p/ não formar ruas em ordem alfabética)
const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const mantidos = [];
const novos = [];
for (const nome of nomes) {
  const fila = porNome.get(nome);
  if (fila && fila.length) mantidos.push(fila.shift());
  else novos.push(nome);
}
novos.sort((a, b) => hash(a) - hash(b) || a.localeCompare(b));
for (const nome of novos) {
  mantidos.push({ houseId: 'casa-' + String(nextHouse++).padStart(4, '0'), displayName: nome, lotIndex: nextLot++ });
}
const removidos = [...porNome.values()].flat().length;
mantidos.sort((a, b) => a.lotIndex - b.lotIndex);
writeFileSync(destino, JSON.stringify({ version: 1, nextHouse, nextLot, members: mantidos }, null, 1) + '\n');
console.log(`${mantidos.length} casas (${novos.length} novas, ${removidos} removidas) -> public/data/membros.json`);
