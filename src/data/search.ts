import type { Member } from './members';

/** Só para comparar: tira acentos, caixa e espaços extras. O nome exibido nunca muda. */
export function normalize(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ').trim();
}

export interface Indexed { member: Member; key: string; }

export function buildIndex(members: Member[]): Indexed[] {
  return members.map((member) => ({ member, key: normalize(member.displayName) }));
}

export function search(index: Indexed[], query: string, limit = 60): Member[] {
  const q = normalize(query);
  if (!q) return index.slice(0, limit).map((i) => i.member);
  const starts: Member[] = [];
  const contains: Member[] = [];
  const digits = q.replace(/^casa\s*/, '');
  for (const i of index) {
    if (i.key.startsWith(q)) starts.push(i.member);
    else if (i.key.includes(q) || (/^\d+$/.test(digits) && i.member.houseId.endsWith(digits.padStart(4, '0')))) contains.push(i.member);
  }
  return starts.concat(contains).slice(0, limit);
}

export const houseNumber = (m: Member) => 'Casa ' + m.houseId.replace('casa-', '');
