import { describe, expect, it } from 'vitest';
import { lotAt, planCity, groundHeight, PITCH, BLOCK, LOT_W, LOT_D } from '../src/world/layout';
import { validateMembers, demoMembers } from '../src/data/members';
import { buildIndex, search, normalize } from '../src/data/search';

describe('planta da cidade', () => {
  it('posições dos lotes são determinísticas e não mudam quando a cidade cresce', () => {
    const antes = Array.from({ length: 300 }, (_, i) => ({ ...lotAt(i), cell: undefined }));
    planCity(999); // força gerar até 1000 lotes
    const depois = Array.from({ length: 300 }, (_, i) => ({ ...lotAt(i), cell: undefined }));
    expect(depois).toEqual(antes);
  });

  it('nenhum lote se sobrepõe e todos ficam dentro da quadra (fora da rua e da praça)', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      const l = lotAt(i);
      const key = `${l.x},${l.z}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
      expect(l.cell.i === 0 && l.cell.j === 0).toBe(false);
      expect(l.cell.park).toBe(false);
      const cx = l.cell.i * PITCH, cz = l.cell.j * PITCH;
      expect(Math.abs(l.x - cx) + LOT_W / 2).toBeLessThanOrEqual(BLOCK / 2 + 1e-9);
      expect(Math.abs(l.z - cz) + LOT_D / 2).toBeLessThanOrEqual(BLOCK / 2 + 1e-9);
    }
  });

  it.each([0, 1, 30, 100, 300, 1000])('gera só os anéis necessários para %i casas', (n) => {
    const plan = planCity(n - 1);
    expect(plan.lots.length).toBeGreaterThanOrEqual(n);
    const rings = n === 0 ? 1 : lotAt(n - 1).cell.ring;
    expect(plan.rings).toBe(rings);
  });

  it('altura do chão: rua, calçada e quadra', () => {
    expect(groundHeight(0, 0)).toBeCloseTo(0.22);
    expect(groundHeight(PITCH / 2, 10)).toBe(0); // meio da rua
    expect(groundHeight(BLOCK / 2 + 1, 0)).toBeCloseTo(0.15);
  });
});

describe('lista de membros', () => {
  it('valida ids e lotes únicos e mantém o apelido exatamente como veio', () => {
    const { members, warnings } = validateMembers({
      members: [
        { houseId: 'casa-0001', displayName: '  Júlia  ', lotIndex: 0 },
        { houseId: 'casa-0002', displayName: '<img src=x onerror=alert(1)>', lotIndex: 1 },
        { houseId: 'casa-0002', displayName: 'repetido', lotIndex: 2 },
        { houseId: 'casa-0003', displayName: 'mesmo lote', lotIndex: 1 },
        { houseId: 'casa-0004', displayName: 'Ana', lotIndex: 3 },
        { houseId: 'casa-0005', displayName: 'Ana', lotIndex: 4 },
        { houseId: 'x', displayName: 'inválido', lotIndex: 5 },
      ],
    });
    expect(members.map((m) => m.houseId)).toEqual(['casa-0001', 'casa-0002', 'casa-0004', 'casa-0005']);
    expect(members[0].displayName).toBe('  Júlia  ');
    expect(members[1].displayName).toBe('<img src=x onerror=alert(1)>');
    expect(warnings.length).toBe(3);
  });

  it('arquivo vazio ou quebrado vira lista vazia', () => {
    expect(validateMembers({}).members).toEqual([]);
    expect(validateMembers({ version: 1, members: [] }).members).toEqual([]);
  });

  it('dados de teste são marcados como [TESTE]', () => {
    expect(demoMembers(30).every((m) => m.displayName.startsWith('[TESTE]'))).toBe(true);
  });
});

describe('busca', () => {
  const idx = buildIndex([
    { houseId: 'casa-0001', displayName: 'João Ação', lotIndex: 0 },
    { houseId: 'casa-0002', displayName: 'joana', lotIndex: 1 },
    { houseId: 'casa-0003', displayName: 'Ana', lotIndex: 2 },
    { houseId: 'casa-0004', displayName: 'Ana', lotIndex: 3 },
    { houseId: 'casa-0042', displayName: '[ADN] Bxn 🇵🇹', lotIndex: 4 },
  ]);
  it('ignora acentos, caixa e espaços extras', () => {
    expect(normalize('  JOÃO   Ação ')).toBe('joao acao');
    expect(search(idx, 'joao').map((m) => m.houseId)).toEqual(['casa-0001']);
    expect(search(idx, 'ACAO').map((m) => m.houseId)).toEqual(['casa-0001']);
  });
  it('busca parcial, início primeiro', () => {
    expect(search(idx, 'jo').map((m) => m.houseId)).toEqual(['casa-0001', 'casa-0002']);
    expect(search(idx, 'an').map((m) => m.houseId)).toEqual(['casa-0003', 'casa-0004', 'casa-0002']);
  });
  it('apelidos repetidos aparecem como casas diferentes', () => {
    expect(search(idx, 'ana').filter((m) => m.displayName === 'Ana').length).toBe(2);
  });
  it('acha pelo número da casa e por nomes com símbolos', () => {
    expect(search(idx, 'casa 42').map((m) => m.houseId)).toEqual(['casa-0042']);
    expect(search(idx, 'bxn').map((m) => m.houseId)).toEqual(['casa-0042']);
  });
  it('sem resultado devolve vazio', () => {
    expect(search(idx, 'zzz')).toEqual([]);
  });
});
