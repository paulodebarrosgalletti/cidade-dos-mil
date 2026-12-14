import { describe, it, expect } from 'vitest';
import { temPalavrao, limpaTexto, limpaNome } from '../src/net/filtro';
describe('filtro do chat', () => {
  it('bloqueia palavrões e variações', () => {
    for (const s of ['p0rr4', 'Comedor de trans', 'vai tomar no c* fdp', 'CARALHO', 'filho da puta', 'betano.com']) expect(temPalavrao(s) || limpaTexto(s) !== s).toBe(true);
  });
  it('não bloqueia palavras normais', () => {
    for (const s of ['picanha boa', 'controla a câmera', 'computador novo', 'vamos rolar ali', 'bom dia galera', 'Gorilliz Gamer', 'macaxeira']) expect(temPalavrao(s)).toBe(false);
  });
  it('tira links e limpa nomes', () => {
    expect(limpaTexto('entra em discord.gg/abc')).toBe('');
    expect(limpaNome('silva ama loiras')).toBe('silva ama loiras');
    expect(limpaNome('Comedor de trans')).toBe('Morador');
  });
});
