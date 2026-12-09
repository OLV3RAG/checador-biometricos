-- Migración: horas extra, bonos y deducciones de la raya semanal.
-- Pegar en el SQL Editor de Supabase. Es seguro ejecutarla más de una vez.

alter table public.empresa_config
  add column if not exists factor_hora_extra_doble numeric(8,2) not null default 2.0;

alter table public.empresa_config
  add column if not exists factor_hora_extra_triple numeric(8,2) not null default 3.0;

alter table public.trabajadores
  add column if not exists infonavit_semanal numeric(12,2) not null default 0;

alter table public.trabajadores
  add column if not exists prestamo_semanal numeric(12,2) not null default 0;

create table if not exists public.ajustes_nomina_semanal (
  id uuid primary key default gen_random_uuid(),
  trabajador_id uuid not null references public.trabajadores (id) on delete cascade,
  semana_inicio date not null,
  horas_extra_dobles numeric(8,2) not null default 0 check (horas_extra_dobles >= 0),
  horas_extra_triples numeric(8,2) not null default 0 check (horas_extra_triples >= 0),
  bonos_destajo numeric(12,2) not null default 0 check (bonos_destajo >= 0),
  deduccion_prestamo numeric(12,2) not null default 0 check (deduccion_prestamo >= 0),
  deduccion_infonavit numeric(12,2) not null default 0 check (deduccion_infonavit >= 0),
  otras_deducciones numeric(12,2) not null default 0 check (otras_deducciones >= 0),
  notas text,
  created_at timestamptz not null default now(),
  unique (trabajador_id, semana_inicio)
);

alter table public.ajustes_nomina_semanal enable row level security;

drop policy if exists ajustes_nomina_semanal_anon_all on public.ajustes_nomina_semanal;
create policy ajustes_nomina_semanal_anon_all
  on public.ajustes_nomina_semanal
  for all
  to anon, authenticated
  using (true)
  with check (true);

grant select, insert, update, delete on public.ajustes_nomina_semanal to anon, authenticated, service_role;

create index if not exists registros_checadas_trabajador_fecha_idx
  on public.registros_checadas (trabajador_id, fecha_hora desc);

create or replace function public.bloquear_checada_duplicada()
returns trigger
language plpgsql
as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.trabajador_id::text)::bigint);
  if exists (
    select 1
    from public.registros_checadas
    where trabajador_id = new.trabajador_id
      and id is distinct from new.id
      and fecha_hora > new.fecha_hora - interval '2 minutes'
      and fecha_hora < new.fecha_hora + interval '2 minutes'
  ) then
    raise exception 'Checada duplicada en menos de 2 minutos';
  end if;
  return new;
end;
$$;

drop trigger if exists registros_checadas_antiduplicado on public.registros_checadas;
create trigger registros_checadas_antiduplicado
  before insert on public.registros_checadas
  for each row
  execute function public.bloquear_checada_duplicada();
