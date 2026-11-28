-- Rode este script uma vez no Supabase: SQL Editor > New query > colar > Run.

create table if not exists public.tarefas (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  titulo      text not null check (char_length(titulo) between 1 and 300),
  categoria   text not null default 'estudos' check (categoria in ('trabalho', 'estudos')),
  materia     text,
  data        date,
  prioridade  text not null default 'media' check (prioridade in ('alta', 'media', 'baixa')),
  notas       text,
  concluida   boolean not null default false,
  criado_em   timestamptz not null default now()
);

create index if not exists tarefas_user_data_idx on public.tarefas (user_id, data);

-- Só usuários logados acessam a tabela pela API (anônimos não).
revoke all on public.tarefas from anon;
grant select, insert, update, delete on public.tarefas to authenticated;

-- Cada pessoa só enxerga e altera as próprias tarefas.
alter table public.tarefas enable row level security;

drop policy if exists "dono le" on public.tarefas;
drop policy if exists "dono cria" on public.tarefas;
drop policy if exists "dono altera" on public.tarefas;
drop policy if exists "dono apaga" on public.tarefas;

create policy "dono le"     on public.tarefas for select using (auth.uid() = user_id);
create policy "dono cria"   on public.tarefas for insert with check (auth.uid() = user_id);
create policy "dono altera" on public.tarefas for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "dono apaga"  on public.tarefas for delete using (auth.uid() = user_id);
