-- Checador biométrico y pre-nómina de obra
-- Pegar completo en el SQL Editor de Supabase.
-- La identidad de la constructora vive solo en empresa_config (marca blanca).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table if not exists public.empresa_config (
  id uuid primary key default gen_random_uuid(),
  nombre_comercial text not null,
  razon_social text not null,
  rfc text not null,
  logo_url text,
  color_primario text not null default '#0F3D6E',
  tolerancia_minutos integer not null default 15 check (tolerancia_minutos >= 0 and tolerancia_minutos <= 180),
  retardos_por_falta integer not null default 3 check (retardos_por_falta >= 1 and retardos_por_falta <= 30),
  pago_septimo_dia boolean not null default true,
  pin_kiosco text not null default '1234' check (pin_kiosco ~ '^[0-9]{4}$' or pin_kiosco ~ '^[0-9]{6}$'),
  requerir_prueba_vida boolean not null default true,
  factor_hora_extra_doble numeric(8,2) not null default 2.0 check (factor_hora_extra_doble >= 0),
  factor_hora_extra_triple numeric(8,2) not null default 3.0 check (factor_hora_extra_triple >= 0),
  updated_at timestamptz not null default now()
);

alter table public.empresa_config
  add column if not exists requerir_prueba_vida boolean not null default true;

alter table public.empresa_config
  add column if not exists factor_hora_extra_doble numeric(8,2) not null default 2.0;

alter table public.empresa_config
  add column if not exists factor_hora_extra_triple numeric(8,2) not null default 3.0;

alter table public.empresa_config
  add column if not exists pin_kiosco text not null default '1234';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'empresa_config_pin_kiosco_check'
  ) then
    alter table public.empresa_config
      add constraint empresa_config_pin_kiosco_check
      check (pin_kiosco ~ '^[0-9]{4}$' or pin_kiosco ~ '^[0-9]{6}$');
  end if;
end $$;

create table if not exists public.obras (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  codigo_obra text not null unique,
  direccion text not null default '',
  latitud double precision,
  longitud double precision,
  radio_metros integer not null default 150 check (radio_metros > 0 and radio_metros <= 5000),
  activa boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.horarios (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  hora_entrada time not null,
  hora_salida time not null,
  dias_laborales jsonb not null default '[1,2,3,4,5,6]'::jsonb
);

create table if not exists public.trabajadores (
  id uuid primary key default gen_random_uuid(),
  numero_empleado text not null unique,
  nombre_completo text not null,
  puesto text not null,
  salario_diario numeric(12,2) not null check (salario_diario >= 0),
  obra_id uuid not null references public.obras (id) on delete restrict,
  horario_id uuid not null references public.horarios (id) on delete restrict,
  descriptor_facial jsonb,
  foto_url text,
  activo boolean not null default true,
  infonavit_semanal numeric(12,2) not null default 0 check (infonavit_semanal >= 0),
  prestamo_semanal numeric(12,2) not null default 0 check (prestamo_semanal >= 0),
  created_at timestamptz not null default now()
);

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

create table if not exists public.dias_festivos (
  id uuid primary key default gen_random_uuid(),
  fecha date not null unique,
  descripcion text not null,
  factor_pago numeric(6,2) not null default 3.0 check (factor_pago >= 0),
  aplica_descanso_pagado boolean not null default true
);

create table if not exists public.registros_checadas (
  id uuid primary key default gen_random_uuid(),
  trabajador_id uuid not null references public.trabajadores (id) on delete cascade,
  obra_id uuid not null references public.obras (id) on delete restrict,
  tipo text not null check (tipo in ('ENTRADA', 'SALIDA')),
  fecha_hora timestamptz not null default now(),
  latitud double precision,
  longitud double precision,
  dentro_geocerca boolean not null default false,
  foto_evidencia_url text,
  origen text not null check (origen in ('KIOSCO', 'MANUAL')),
  synced boolean not null default true
);

create table if not exists public.incidencias (
  id uuid primary key default gen_random_uuid(),
  trabajador_id uuid not null references public.trabajadores (id) on delete cascade,
  fecha date not null,
  tipo text not null check (tipo in ('FALTA', 'RETARDO', 'INCAPACIDAD', 'PERMISO_GOCE', 'PERMISO_SIN_GOCE')),
  justificada boolean not null default false,
  notas text,
  created_at timestamptz not null default now(),
  unique (trabajador_id, fecha, tipo)
);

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

create index if not exists registros_checadas_obra_fecha_idx
  on public.registros_checadas (obra_id, fecha_hora desc);

create index if not exists incidencias_trabajador_fecha_idx
  on public.incidencias (trabajador_id, fecha);

create index if not exists trabajadores_obra_idx
  on public.trabajadores (obra_id);

-- ---------------------------------------------------------------------------
-- Fila editable de identidad. Cámbiala desde /configuracion; no dupliques marcas en el código.
-- ---------------------------------------------------------------------------

insert into public.empresa_config (
  nombre_comercial,
  razon_social,
  rfc,
  logo_url,
  color_primario,
  tolerancia_minutos,
  retardos_por_falta,
  pago_septimo_dia
)
select
  'Mi Constructora',
  'Mi Constructora S.A. de C.V.',
  'XAXX010101000',
  null,
  '#0F3D6E',
  15,
  3,
  true
where not exists (select 1 from public.empresa_config);

-- Horarios base para poder asignar cuadrillas. 1 = lunes … 6 = sábado.
insert into public.horarios (id, nombre, hora_entrada, hora_salida, dias_laborales)
values
  (
    '22222222-2222-4222-8222-222222222221',
    'Jornada de obra',
    '08:00',
    '17:00',
    '[1,2,3,4,5,6]'::jsonb
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    'Velada',
    '19:00',
    '07:00',
    '[1,2,3,4,5,6]'::jsonb
  )
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- RLS
-- Políticas abiertas para anon y authenticated en esta primera versión,
-- para que el panel y el kiosco funcionen con la anon key.
-- Cuando exista login por rol, sustituir USING (true) por reglas de membresía.
-- ---------------------------------------------------------------------------

alter table public.empresa_config enable row level security;
alter table public.obras enable row level security;
alter table public.horarios enable row level security;
alter table public.trabajadores enable row level security;
alter table public.dias_festivos enable row level security;
alter table public.registros_checadas enable row level security;
alter table public.incidencias enable row level security;

do $$
declare
  tabla text;
begin
  foreach tabla in array array[
    'empresa_config',
    'obras',
    'horarios',
    'trabajadores',
    'dias_festivos',
    'registros_checadas',
    'incidencias',
    'ajustes_nomina_semanal'
  ]
  loop
    execute format('drop policy if exists %I on public.%I', tabla || '_anon_all', tabla);
    execute format(
      'create policy %I on public.%I for all to anon, authenticated using (true) with check (true)',
      tabla || '_anon_all',
      tabla
    );
  end loop;
end $$;

-- En proyectos nuevos de Supabase la anon key no hereda privilegios sobre
-- public. Sin este GRANT, PostgREST responde "permission denied for table"
-- aunque la política RLS exista.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to anon, authenticated, service_role;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Storage: logos público, evidencias privado
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('logos', 'logos', true, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']),
  ('evidencias', 'evidencias', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists logos_lectura_publica on storage.objects;
create policy logos_lectura_publica
  on storage.objects for select
  to public
  using (bucket_id = 'logos');

drop policy if exists logos_escritura on storage.objects;
create policy logos_escritura
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'logos');

drop policy if exists logos_actualizacion on storage.objects;
create policy logos_actualizacion
  on storage.objects for update
  to anon, authenticated
  using (bucket_id = 'logos')
  with check (bucket_id = 'logos');

drop policy if exists logos_borrado on storage.objects;
create policy logos_borrado
  on storage.objects for delete
  to anon, authenticated
  using (bucket_id = 'logos');

drop policy if exists evidencias_lectura on storage.objects;
create policy evidencias_lectura
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'evidencias');

drop policy if exists evidencias_escritura on storage.objects;
create policy evidencias_escritura
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'evidencias');

drop policy if exists evidencias_actualizacion on storage.objects;
create policy evidencias_actualizacion
  on storage.objects for update
  to anon, authenticated
  using (bucket_id = 'evidencias')
  with check (bucket_id = 'evidencias');

drop policy if exists evidencias_borrado on storage.objects;
create policy evidencias_borrado
  on storage.objects for delete
  to anon, authenticated
  using (bucket_id = 'evidencias');
