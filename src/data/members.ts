export interface Member {
  houseId: string;
  displayName: string;
  lotIndex: number;
}
export interface MemberData {
  members: Member[];
  demo: boolean;
  warnings: string[];
}

const MAX_NAME = 64;

/** Valida a lista: ids/lotes únicos, nomes como texto. Nunca normaliza o nome exibido. */
export function validateMembers(raw: unknown): { members: Member[]; warnings: string[] } {
  const warnings: string[] = [];
  const list = (raw as { members?: unknown })?.members;
  if (!Array.isArray(list)) return { members: [], warnings: ['Arquivo de membros sem lista "members".'] };
  const ids = new Set<string>();
  const lots = new Set<number>();
  const out: Member[] = [];
  for (const item of list) {
    const m = item as Partial<Member>;
    if (typeof m?.houseId !== 'string' || !/^casa-\d{4,}$/.test(m.houseId)) { warnings.push('houseId inválido ignorado'); continue; }
    if (typeof m.displayName !== 'string' || !m.displayName.trim()) { warnings.push(`${m.houseId}: apelido vazio`); continue; }
    if (!Number.isInteger(m.lotIndex) || (m.lotIndex as number) < 0) { warnings.push(`${m.houseId}: lote inválido`); continue; }
    if (ids.has(m.houseId)) { warnings.push(`${m.houseId}: id repetido`); continue; }
    if (lots.has(m.lotIndex as number)) { warnings.push(`${m.houseId}: lote repetido`); continue; }
    ids.add(m.houseId);
    lots.add(m.lotIndex as number);
    out.push({ houseId: m.houseId, displayName: m.displayName.slice(0, MAX_NAME), lotIndex: m.lotIndex as number });
  }
  out.sort((a, b) => a.lotIndex - b.lotIndex);
  return { members: out, warnings };
}

export function demoMembers(n: number): Member[] {
  const extras = ['Júlia Ação', 'Nome Muito Comprido Para Uma Placa Só', '<b>html</b>', 'Teste Duplicado', 'Teste Duplicado'];
  return Array.from({ length: n }, (_, i) => ({
    houseId: 'casa-' + String(i + 1).padStart(4, '0'),
    displayName: i < extras.length ? `[TESTE] ${extras[i]}` : `[TESTE] Morador ${String(i + 1).padStart(3, '0')}`,
    lotIndex: i,
  }));
}

export async function loadMembers(): Promise<MemberData> {
  const params = new URLSearchParams(location.search);
  const demo = import.meta.env.DEV ? params.get('demo') : null;
  if (demo !== null) {
    const n = Math.max(0, Math.min(2000, Number(demo) || 0));
    return { members: demoMembers(n), demo: true, warnings: [] };
  }
  const res = await fetch('./data/membros.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Não foi possível carregar a lista de casas (HTTP ${res.status}).`);
  const { members, warnings } = validateMembers(await res.json());
  return { members, demo: false, warnings };
}
