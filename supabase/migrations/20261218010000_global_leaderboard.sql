-- FocusBro : plus de notion d'amis. Tous les inscrits voient les séances de tout le monde
-- et un classement global. Les tables d'amitié restent en base (inutilisées) pour ne rien perdre.

-- Séances, exercices et séries visibles par tous les inscrits.
drop policy if exists "séances : visibles par les amis" on public.workouts;
drop policy if exists "séances : partagées aux amis" on public.workouts;
create policy "séances : visibles par tous les inscrits" on public.workouts
  for select to authenticated using (true);

create or replace function public.can_see_workout(w uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (select 1 from public.workouts x where x.id = w);
$$;

-- Sécurité : link_friends(other, true) permettait de forcer une amitié. Réservée aux fonctions internes.
revoke execute on function public.link_friends(uuid, boolean) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function public.link_friends(uuid, boolean) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke execute on function public.link_friends(uuid, boolean) from authenticated';
  end if;
end $$;

-- Prénom et pseudo de tous les inscrits (jamais taille, poids, etc.).
create function public.public_profiles()
returns table (user_id uuid, display_name text, username text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.display_name, p.username from public.profiles p where auth.uid() is not null;
$$;

-- Classement global depuis `since` : toutes les mesures, l'appli choisit l'ordre.
-- Régularité = jours actifs (jours distincts avec au moins une séance, heure de Paris).
create function public.leaderboard(since timestamptz)
returns table (
  user_id uuid, display_name text, username text,
  active_days bigint, sessions bigint, minutes bigint, km numeric, tonnage_kg numeric, is_me boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with w as (
    select x.* from public.workouts x where x.performed_at >= since and x.performed_at <= now()
  ),
  tonnage as (
    select w.user_id, sum(coalesce(s.weight_kg, 0) * s.reps) as kg
    from w
    join public.workout_exercises e on e.workout_id = w.id
    join public.exercise_sets s on s.exercise_id = e.id
    where w.category = 'muscu' and coalesce(e.load_type, '') <> 'temps'
    group by w.user_id
  )
  select p.id, p.display_name, p.username,
    count(distinct (w.performed_at at time zone 'Europe/Paris')::date),
    count(w.id),
    coalesce(sum(w.duration_min), 0)::bigint,
    coalesce(sum(w.distance_km), 0)::numeric,
    coalesce(max(t.kg), 0)::numeric,
    p.id = auth.uid()
  from public.profiles p
  left join w on w.user_id = p.id
  left join tonnage t on t.user_id = p.id
  where auth.uid() is not null
  group by p.id, p.display_name, p.username;
$$;

revoke execute on function public.public_profiles(), public.leaderboard(timestamptz) from public;
grant execute on function public.public_profiles(), public.leaderboard(timestamptz) to authenticated;
