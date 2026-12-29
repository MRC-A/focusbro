-- FocusBro : la charge des haltères est notée par haltère, le classement compte maintenant les deux.
-- Un nom au singulier sans « unilatéral » (« Extension triceps haltère ») désigne un seul haltère.
-- Même règle que `dumbbells` dans src/lib/workouts/compare.ts. Ne change aucune donnée enregistrée.
create or replace function public.leaderboard(since timestamptz)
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
    select w.user_id, sum(
      coalesce(s.weight_kg, 0) * s.reps
      * case
          when coalesce(e.load_type, case when n.name ~ 'haltere|dumbbell|db\M' then 'halteres' end) is distinct from 'halteres' then 1
          when n.name ~ '\mhaltere\M' and n.name !~ 'halteres\M' and n.name !~ 'unilat' then 1
          else 2
        end
    ) as kg
    from w
    join public.workout_exercises e on e.workout_id = w.id
    join public.exercise_sets s on s.exercise_id = e.id
    cross join lateral (select translate(lower(e.name), 'èéê', 'eee') as name) n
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
