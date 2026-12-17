-- Discipline : schéma initial
-- Deux catégories de séances : muscu (exercices + séries) et cardio (course, padel, foot…).

-- ---------------------------------------------------------------------------
-- Profils
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  username text unique check (username ~ '^[a-z0-9_]{3,24}$'),
  height_cm numeric(5, 1) check (height_cm between 100 and 250),
  weight_kg numeric(5, 1) check (weight_kg between 30 and 250),
  weekly_goal smallint not null default 4 check (weekly_goal between 1 and 14),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Création automatique du profil à l'inscription.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1), '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Séances
-- ---------------------------------------------------------------------------
create type public.workout_category as enum ('muscu', 'cardio');
create type public.cardio_type as enum (
  'course', 'padel', 'foot', 'velo', 'natation', 'marche', 'randonnee', 'autre'
);
create type public.workout_source as enum ('manuel', 'claude', 'strava');

create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category public.workout_category not null,
  cardio_type public.cardio_type,
  title text not null default '' check (char_length(title) <= 120),
  performed_at timestamptz not null default now(),
  duration_min integer check (duration_min between 0 and 1440),
  distance_km numeric(7, 3) check (distance_km >= 0),
  elevation_m integer check (elevation_m >= 0),
  avg_hr smallint check (avg_hr between 30 and 250),
  rpe smallint check (rpe between 1 and 10),
  notes text not null default '' check (char_length(notes) <= 4000),
  source public.workout_source not null default 'manuel',
  external_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Un type de cardio uniquement (et obligatoirement) pour le cardio.
  constraint cardio_type_matches_category check (
    (category = 'cardio') = (cardio_type is not null)
  ),
  -- Évite les doublons quand Claude renvoie deux fois la même sortie Strava.
  constraint workouts_external_unique unique (user_id, source, external_id)
);

create index workouts_user_performed_idx on public.workouts (user_id, performed_at desc);

create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.workouts (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  position smallint not null check (position >= 0),
  name text not null check (char_length(name) between 1 and 80),
  notes text not null default '' check (char_length(notes) <= 1000),
  unique (workout_id, position)
);

create index workout_exercises_user_name_idx on public.workout_exercises (user_id, lower(name));

create table public.exercise_sets (
  id uuid primary key default gen_random_uuid(),
  exercise_id uuid not null references public.workout_exercises (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  position smallint not null check (position >= 0),
  reps smallint not null check (reps between 0 and 500),
  weight_kg numeric(6, 2) check (weight_kg >= 0),
  rpe smallint check (rpe between 1 and 10),
  unique (exercise_id, position)
);

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------
create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger workouts_touch before update on public.workouts
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Sécurité : chacun ne voit et ne modifie que ses propres données.
-- (Le partage entre amis arrivera dans une migration dédiée.)
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.workouts enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.exercise_sets enable row level security;

create policy "profil : lecture perso" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "profil : modif perso" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "séances : tout perso" on public.workouts
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "exercices : tout perso" on public.workout_exercises
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.workouts w where w.id = workout_id and w.user_id = (select auth.uid()))
  );

create policy "séries : tout perso" on public.exercise_sets
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.workout_exercises e where e.id = exercise_id and e.user_id = (select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- Enregistrement d'une séance complète en une transaction.
-- Utilisé par le formulaire de l'app et par le serveur MCP (Claude).
-- Si (source, external_id) existe déjà, la séance est mise à jour au lieu d'être dupliquée.
-- ---------------------------------------------------------------------------
create function public.save_workout(payload jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
  v_ex jsonb;
  v_ex_id uuid;
  v_set jsonb;
  v_ex_pos int := 0;
  v_set_pos int;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  insert into public.workouts (
    user_id, category, cardio_type, title, performed_at, duration_min, distance_km,
    elevation_m, avg_hr, rpe, notes, source, external_id
  ) values (
    v_user,
    (payload ->> 'category')::public.workout_category,
    (payload ->> 'cardio_type')::public.cardio_type,
    coalesce(payload ->> 'title', ''),
    coalesce((payload ->> 'performed_at')::timestamptz, now()),
    (payload ->> 'duration_min')::integer,
    (payload ->> 'distance_km')::numeric,
    (payload ->> 'elevation_m')::integer,
    (payload ->> 'avg_hr')::smallint,
    (payload ->> 'rpe')::smallint,
    coalesce(payload ->> 'notes', ''),
    coalesce((payload ->> 'source')::public.workout_source, 'manuel'),
    payload ->> 'external_id'
  )
  on conflict (user_id, source, external_id) do update set
    category = excluded.category,
    cardio_type = excluded.cardio_type,
    title = excluded.title,
    performed_at = excluded.performed_at,
    duration_min = excluded.duration_min,
    distance_km = excluded.distance_km,
    elevation_m = excluded.elevation_m,
    avg_hr = excluded.avg_hr,
    rpe = excluded.rpe,
    notes = excluded.notes
  returning id into v_id;

  -- Sur une mise à jour, on remplace les exercices.
  delete from public.workout_exercises where workout_id = v_id;

  for v_ex in select * from jsonb_array_elements(coalesce(payload -> 'exercises', '[]'::jsonb)) loop
    insert into public.workout_exercises (workout_id, user_id, position, name, notes)
    values (v_id, v_user, v_ex_pos, v_ex ->> 'name', coalesce(v_ex ->> 'notes', ''))
    returning id into v_ex_id;
    v_ex_pos := v_ex_pos + 1;

    v_set_pos := 0;
    for v_set in select * from jsonb_array_elements(coalesce(v_ex -> 'sets', '[]'::jsonb)) loop
      insert into public.exercise_sets (exercise_id, user_id, position, reps, weight_kg, rpe)
      values (
        v_ex_id, v_user, v_set_pos,
        (v_set ->> 'reps')::smallint,
        (v_set ->> 'weight_kg')::numeric,
        (v_set ->> 'rpe')::smallint
      );
      v_set_pos := v_set_pos + 1;
    end loop;
  end loop;

  return v_id;
end;
$$;

grant execute on function public.save_workout(jsonb) to authenticated;
