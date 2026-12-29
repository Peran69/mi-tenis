-- Pega esto en Supabase > SQL Editor > Run

create table if not exists players (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  hand text,          -- 'D' diestro / 'I' zurdo
  backhand text,      -- '1' una mano / '2' dos manos
  style text,
  strengths text,
  weaknesses text,
  contact text,
  notes text,
  photo text,         -- foto del rival (JPEG pequeño en base64)
  created_at timestamptz default now()
);

-- Si la tabla players ya existía, añade la columna de foto:
alter table players add column if not exists photo text;

create table if not exists matches (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  player_id uuid references players(id) on delete set null,
  date date not null,
  time text,
  place text,
  surface text,
  type text,          -- amistoso / torneo / liga / entrenamiento
  status text not null default 'played',  -- 'played' | 'scheduled'
  sets text,          -- "6-4 3-6 7-5" (tus juegos primero)
  result text,        -- 'W' | 'L'
  notes text,
  created_at timestamptz default now()
);

-- Acceso a la API para usuarios con sesión (necesario si el proyecto se creó sin "Grant API access to new tables")
grant usage on schema public to authenticated;
grant select, insert, update, delete on players, matches to authenticated;

alter table players enable row level security;
alter table matches enable row level security;

create policy "own players" on players for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own matches" on matches for all using (user_id = auth.uid()) with check (user_id = auth.uid());
