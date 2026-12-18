-- ============================================================
-- PELADA DO TUPI — Schema (Supabase / Postgres)
-- Cole este arquivo inteiro no SQL Editor e execute (Run).
-- ============================================================

-- ---------- Tabelas ----------

create table if not exists public.jogadores (
  id        uuid primary key default gen_random_uuid(),
  nome      text not null unique,
  criado_em timestamptz not null default now()
);

create table if not exists public.rodadas (
  id          uuid primary key default gen_random_uuid(),
  data        date not null unique,
  observacoes text,
  criado_em   timestamptz not null default now()
);

create table if not exists public.rodada_membros (
  rodada_id  uuid not null references public.rodadas(id) on delete cascade,
  jogador_id uuid not null references public.jogadores(id),
  time       int  not null check (time between 1 and 3),
  primary key (rodada_id, jogador_id)
);

create table if not exists public.rodada_resultado (
  rodada_id uuid primary key references public.rodadas(id) on delete cascade,
  vencedor  int check (vencedor between 1 and 3),  -- null quando empate
  empate    boolean not null default false
);

create index if not exists idx_rodada_membros_jogador on public.rodada_membros (jogador_id);
create index if not exists idx_rodadas_data on public.rodadas (data);

-- ---------- RLS: leitura pública, escrita só via Edge Function ----------
-- (A Edge Function usa a service key, que ignora RLS.)

alter table public.jogadores        enable row level security;
alter table public.rodadas          enable row level security;
alter table public.rodada_membros   enable row level security;
alter table public.rodada_resultado enable row level security;

drop policy if exists "leitura publica jogadores" on public.jogadores;
create policy "leitura publica jogadores" on public.jogadores for select using (true);

drop policy if exists "leitura publica rodadas" on public.rodadas;
create policy "leitura publica rodadas" on public.rodadas for select using (true);

drop policy if exists "leitura publica rodada_membros" on public.rodada_membros;
create policy "leitura publica rodada_membros" on public.rodada_membros for select using (true);

drop policy if exists "leitura publica rodada_resultado" on public.rodada_resultado;
create policy "leitura publica rodada_resultado" on public.rodada_resultado for select using (true);

-- Necessário porque "Grant API access to new tables" ficou desligado na criação:
grant usage on schema public to anon, authenticated, service_role;
grant select on public.jogadores, public.rodadas, public.rodada_membros, public.rodada_resultado to anon, authenticated;
-- A Edge Function usa a service_role: ignora RLS, mas precisa desses privilégios para gravar.
grant select, insert, update, delete on public.jogadores, public.rodadas, public.rodada_membros, public.rodada_resultado to service_role;

-- ---------- Views (referência canônica "todos os tempos") ----------
-- O site recalcula por período no front-end; estas views servem para
-- validar a migração contra a aba "Ranking 2026" da planilha.

create or replace view public.v_estatisticas_jogadores as
select
  j.id,
  j.nome,
  count(m.jogador_id)                                              as presencas,
  count(m.jogador_id) filter (
    where rr.empate = false and rr.vencedor = m.time
  )                                                                as vitorias,
  case when count(m.jogador_id) > 0
       then round(
              count(m.jogador_id) filter (
                where rr.empate = false and rr.vencedor = m.time
              )::numeric / count(m.jogador_id), 4)
       else 0 end                                                  as aproveitamento
from public.jogadores j
left join public.rodada_membros   m  on m.jogador_id  = j.id
left join public.rodada_resultado rr on rr.rodada_id  = m.rodada_id
group by j.id, j.nome;

-- Ranking: Aproveitamento Efetivo (vitórias desc, aproveitamento desc, nome asc)
create or replace view public.v_ranking_efetivo as
select nome, presencas, vitorias, aproveitamento
from public.v_estatisticas_jogadores
order by vitorias desc, aproveitamento desc, nome asc;

-- Ranking: Aproveitamento Geral (aproveitamento desc, nome asc)
create or replace view public.v_ranking_geral as
select nome, presencas, vitorias, aproveitamento
from public.v_estatisticas_jogadores
where presencas > 0
order by aproveitamento desc, nome asc;

-- Ranking: Maiores Presenças (presença desc, nome asc)
create or replace view public.v_ranking_presencas as
select nome, presencas, vitorias, aproveitamento
from public.v_estatisticas_jogadores
order by presencas desc, nome asc;

grant select on public.v_estatisticas_jogadores, public.v_ranking_efetivo,
                   public.v_ranking_geral, public.v_ranking_presencas to anon, authenticated;
