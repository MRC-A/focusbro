-- Séances prévues : préparées à l'avance (par Claude via le connecteur, ou plus tard dans l'app),
-- puis lancées depuis l'accueil avec le formulaire pré-rempli. Privées : elles ne comptent
-- ni dans le calendrier ni dans les stats, et les amis ne les voient pas.

create table public.planned_workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category public.workout_category not null,
  cardio_type public.cardio_type,
  title text not null default '' check (char_length(title) <= 120),
  planned_for date not null,
  duration_min integer check (duration_min between 0 and 1440),
  distance_km numeric(7, 3) check (distance_km >= 0),
  notes text not null default '' check (char_length(notes) <= 4000),
  -- [{ name, notes, sets: [{ reps, weight_kg }] }]
  exercises jsonb not null default '[]' check (jsonb_typeof(exercises) = 'array'),
  -- Séance réellement faite à partir de ce plan (null = encore à faire).
  done_workout_id uuid references public.workouts (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint planned_cardio_type_matches_category check (
    (category = 'cardio') = (cardio_type is not null)
  )
);

create index planned_workouts_user_date_idx on public.planned_workouts (user_id, planned_for);

create trigger planned_workouts_touch before update on public.planned_workouts
  for each row execute function public.touch_updated_at();

alter table public.planned_workouts enable row level security;

create policy "séances prévues : tout perso" on public.planned_workouts
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.planned_workouts to authenticated;
