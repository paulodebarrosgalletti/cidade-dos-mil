-- Cidade dos Mil: rodar uma vez no SQL Editor do Supabase.

-- chat privado (só logados)
drop policy if exists "chat: logados leem" on realtime.messages;
create policy "chat: logados leem" on realtime.messages
  for select to authenticated using (realtime.topic() = 'cidade-chat');
drop policy if exists "chat: logados enviam" on realtime.messages;
create policy "chat: logados enviam" on realtime.messages
  for insert to authenticated with check (realtime.topic() = 'cidade-chat');

-- perfis: nome público de quem entrou com Discord
create table if not exists public.perfis (
  id uuid primary key references auth.users on delete cascade,
  nome text not null check (char_length(nome) between 1 and 24),
  atualizado timestamptz not null default now()
);
alter table public.perfis add column if not exists emblemas text[] not null default '{}';
alter table public.perfis enable row level security;
drop policy if exists "perfis: logados veem" on public.perfis;
create policy "perfis: logados veem" on public.perfis for select to authenticated using (true);
drop policy if exists "perfis: cria o próprio" on public.perfis;
create policy "perfis: cria o próprio" on public.perfis for insert to authenticated with check (id = auth.uid());
drop policy if exists "perfis: edita o próprio" on public.perfis;
create policy "perfis: edita o próprio" on public.perfis for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- amizades: pedido (pendente) e aceito
create table if not exists public.amizades (
  id bigint generated always as identity primary key,
  de uuid not null references auth.users on delete cascade,
  para uuid not null references auth.users on delete cascade,
  status text not null default 'pendente' check (status in ('pendente', 'aceito')),
  criado timestamptz not null default now(),
  check (de <> para),
  unique (de, para)
);
alter table public.amizades enable row level security;
drop policy if exists "amizades: envolvidos veem" on public.amizades;
create policy "amizades: envolvidos veem" on public.amizades for select to authenticated using (auth.uid() in (de, para));
drop policy if exists "amizades: pedir" on public.amizades;
create policy "amizades: pedir" on public.amizades for insert to authenticated with check (de = auth.uid() and status = 'pendente');
drop policy if exists "amizades: aceitar" on public.amizades;
create policy "amizades: aceitar" on public.amizades for update to authenticated using (para = auth.uid()) with check (para = auth.uid() and status = 'aceito');
drop policy if exists "amizades: desfazer" on public.amizades;
create policy "amizades: desfazer" on public.amizades for delete to authenticated using (auth.uid() in (de, para));

-- avisos em tempo real de pedidos
do $$ begin alter publication supabase_realtime add table public.amizades; exception when duplicate_object then null; end $$;
