import type { SupabaseClient } from '@supabase/supabase-js';
import { limpaNome } from './filtro';

/** Amizades (Supabase, tabelas `perfis` e `amizades` com RLS — ver docs/SUPABASE.sql). Só para quem entrou com Discord. */
export interface Amizade { id: number; outro: string; nome: string; status: 'pendente' | 'aceito'; enviadoPorMim: boolean; }

export class Amigos {
  lista: Amizade[] = [];
  onChange: () => void = () => {};
  private uid = '';

  constructor(private sb: SupabaseClient) {}

  async iniciar(uid: string, nome: string) {
    this.uid = uid;
    await this.sb.from('perfis').upsert({ id: uid, nome: limpaNome(nome) });
    await this.carregar();
    this.sb.channel('amizades-' + uid)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'amizades', filter: `para=eq.${uid}` }, () => this.carregar())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'amizades', filter: `de=eq.${uid}` }, () => this.carregar())
      .subscribe();
  }

  async carregar() {
    if (!this.uid) return;
    const { data } = await this.sb.from('amizades').select('id, de, para, status').or(`de.eq.${this.uid},para.eq.${this.uid}`);
    const outros = [...new Set((data ?? []).map((a) => (a.de === this.uid ? a.para : a.de)))];
    const { data: ps } = outros.length ? await this.sb.from('perfis').select('id, nome').in('id', outros) : { data: [] as { id: string; nome: string }[] };
    const nomes = new Map((ps ?? []).map((p) => [p.id, limpaNome(p.nome)]));
    this.lista = (data ?? []).map((a) => {
      const outro = a.de === this.uid ? a.para : a.de;
      return { id: a.id, outro, nome: nomes.get(outro) ?? 'Morador', status: a.status, enviadoPorMim: a.de === this.uid };
    });
    this.onChange();
  }

  async lerEmblemas(): Promise<string[]> {
    const { data } = await this.sb.from('perfis').select('emblemas').eq('id', this.uid).maybeSingle();
    return Array.isArray(data?.emblemas) ? data!.emblemas : [];
  }
  async salvarEmblemas(l: string[]) { if (this.uid) await this.sb.from('perfis').update({ emblemas: l }).eq('id', this.uid); }

  ehAmigo(uid: string) { return this.lista.some((a) => a.outro === uid && a.status === 'aceito'); }
  pendente(uid: string) { return this.lista.find((a) => a.outro === uid && a.status === 'pendente'); }

  async pedir(uid: string) {
    if (!this.uid || uid === this.uid || this.lista.some((a) => a.outro === uid)) return;
    await this.sb.from('amizades').insert({ de: this.uid, para: uid });
    await this.carregar();
  }
  async aceitar(id: number) { await this.sb.from('amizades').update({ status: 'aceito' }).eq('id', id); await this.carregar(); }
  async remover(id: number) { await this.sb.from('amizades').delete().eq('id', id); await this.carregar(); }
}
