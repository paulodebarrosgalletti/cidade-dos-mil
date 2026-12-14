/** Filtro simples de chat e nomes (pt-BR). Roda em quem recebe a mensagem. */
const RAIZES = [
  'porra', 'caralh', 'buceta', 'boceta', 'xoxota', 'piroca', 'pica', 'rola', 'cuzao', 'cuzão', 'arrombad', 'fdp', 'filhodaputa', 'puta', 'putinha', 'vagabund',
  'viad', 'bicha', 'traveco', 'sapatao', 'sapatão', 'macaco', 'crioulo', 'preto imundo', 'retardad', 'mongol', 'estupr', 'pedofil', 'nazi', 'hitler',
  'comedor', 'gozar', 'gozo', 'punheta', 'siririca', 'transar', 'sexo', 'nude', 'nudes', 'porn', 'xvideos', 'onlyfans', 'betano', 'bet365', 'blaze', 'tigrinho',
  'fuck', 'shit', 'bitch', 'nigga', 'nigger', 'cunt', 'dick', 'pussy', 'whore', 'faggot', 'kys', 'se mata', 'suicid',
];
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[4@]/g, 'a').replace(/3/g, 'e').replace(/[1!|]/g, 'i').replace(/0/g, 'o').replace(/5|\$/g, 's').replace(/7/g, 't');
const RX = RAIZES.map((r) => norm(r).replace(/[^a-z ]/g, ''));

/** palavras curtas que só contam como palavra inteira (evita "picanha", "controla", "computador") */
const EXATAS = new Set(['pica', 'picas', 'rola', 'rolas', 'puta', 'putas', 'fdp', 'gozo', 'gozar', 'sexo', 'nude', 'nudes', 'porn', 'kys', 'dick', 'shit', 'bicha', 'bichas', 'macaco', 'macacos', 'nazi', 'comedor']);
export function temPalavrao(s: string) {
  const n = norm(s), palavras = n.split(/[^a-z]+/).filter(Boolean), junto = palavras.join('');
  if (palavras.some((w) => EXATAS.has(w))) return true;
  return RX.some((r) => !EXATAS.has(r) && (r.includes(' ') ? n.includes(r) : r.length >= 5 && junto.includes(r)));
}

/** limpa mensagem: tira links, controle e palavrões (substitui a mensagem inteira) */
export function limpaTexto(s: string) {
  let t = s.replace(/[\u0000-\u001f​-‏‪-‮]/g, '').replace(/\s+/g, ' ').trim();
  if (/(https?:\/\/|www\.|discord\.gg|\.com\b|\.net\b|\.gg\b)/i.test(t)) return '';
  if (temPalavrao(t)) return '🤐';
  return t;
}

export function limpaNome(s: string) {
  const t = String(s ?? '').replace(/[\u0000-\u001f​-‏‪-‮]/g, '').trim().slice(0, 24);
  return !t || temPalavrao(t) ? 'Morador' : t;
}
