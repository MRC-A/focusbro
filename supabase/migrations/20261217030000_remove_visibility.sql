-- FocusBro : plus de séance privée. Toutes les séances sont visibles par les amis.
-- À exécuter APRÈS le déploiement du code qui n'utilise plus la visibilité.

-- Règles d'accès sans visibilité.
drop policy if exists "séances : partagées aux amis" on public.workouts;
create policy "séances : visibles par les amis" on public.workouts
  for select to authenticated using (public.are_friends(user_id, (select auth.uid())));

create or replace function public.can_see_workout(w uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workouts x
    where x.id = w and (x.user_id = auth.uid() or public.are_friends(x.user_id, auth.uid()))
  );
$$;

-- save_workout sans visibilité.
create or replace function public.save_workout(payload jsonb)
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
  v_source public.workout_source := coalesce((payload ->> 'source')::public.workout_source, 'manuel');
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
    v_source,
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

-- Plus de colonnes ni de type de visibilité.
alter table public.workouts drop column visibility;
alter table public.profiles drop column default_visibility;
drop type public.workout_visibility;
