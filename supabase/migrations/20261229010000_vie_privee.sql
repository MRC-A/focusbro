-- FocusBro : notes et fréquence cardiaque privées, plus d'email deviné dans les noms, limites sur les noms et les bravos.
-- À exécuter APRÈS le déploiement du code qui lit les champs privés avec private_fields.

-- ---------------------------------------------------------------------------
-- Notes et fréquence cardiaque : lisibles par leur auteur seulement.
-- Les séances restent visibles par tous les inscrits, on retire donc le droit de lire ces colonnes ;
-- l'auteur les obtient par private_fields. Une nouvelle colonne devra être ajoutée ici pour être lisible.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke select on public.workouts, public.workout_exercises from anon';
  end if;
end $$;
revoke select on public.workouts, public.workout_exercises from authenticated;
grant select (
  id, user_id, category, cardio_type, title, performed_at, duration_min, distance_km,
  elevation_m, rpe, source, external_id, created_at, updated_at
) on public.workouts to authenticated;
grant select (id, workout_id, user_id, position, name, load_type) on public.workout_exercises to authenticated;

-- Champs privés d'une de mes séances (rien si elle est à quelqu'un d'autre).
-- exercise_notes : { "position de l'exercice": "note" }.
create function public.private_fields(w uuid)
returns table (notes text, avg_hr smallint, exercise_notes jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select x.notes, x.avg_hr,
    coalesce(
      (select jsonb_object_agg(e.position::text, e.notes) from public.workout_exercises e where e.workout_id = x.id and e.notes <> ''),
      '{}'::jsonb
    )
  from public.workouts x
  where x.id = w and x.user_id = auth.uid();
$$;

revoke execute on function public.private_fields(uuid) from public;
grant execute on function public.private_fields(uuid) to authenticated;

-- save_workout ne relit plus les colonnes privées : « on conflict do update » avec `excluded` demande
-- le droit de lecture. On insère, et si la séance existe déjà on la met à jour.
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
  on conflict (user_id, source, external_id) do nothing
  returning id into v_id;

  if v_id is null then
    update public.workouts set
      category = (payload ->> 'category')::public.workout_category,
      cardio_type = (payload ->> 'cardio_type')::public.cardio_type,
      title = coalesce(payload ->> 'title', ''),
      performed_at = coalesce((payload ->> 'performed_at')::timestamptz, now()),
      duration_min = (payload ->> 'duration_min')::integer,
      distance_km = (payload ->> 'distance_km')::numeric,
      elevation_m = (payload ->> 'elevation_m')::integer,
      avg_hr = (payload ->> 'avg_hr')::smallint,
      rpe = (payload ->> 'rpe')::smallint,
      notes = coalesce(payload ->> 'notes', '')
    where user_id = v_user and source = v_source and external_id = payload ->> 'external_id'
    returning id into v_id;
    delete from public.workout_exercises where workout_id = v_id;
  end if;

  for v_ex in select * from jsonb_array_elements(coalesce(payload -> 'exercises', '[]'::jsonb)) loop
    insert into public.workout_exercises (workout_id, user_id, position, name, notes, load_type)
    values (v_id, v_user, v_ex_pos, v_ex ->> 'name', coalesce(v_ex ->> 'notes', ''), v_ex ->> 'load_type')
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

-- ---------------------------------------------------------------------------
-- Prénoms : plus de début d'email par défaut, 40 caractères au plus.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 40));
  return new;
end;
$$;

-- Prénoms jamais choisis : ils valent encore le début de l'email.
update public.profiles p set display_name = ''
from auth.users u
where u.id = p.id and p.display_name = split_part(u.email, '@', 1);

update public.profiles set display_name = left(display_name, 40) where char_length(display_name) > 40;
alter table public.profiles add constraint profiles_display_name_length check (char_length(display_name) <= 40);

-- ---------------------------------------------------------------------------
-- Bravos : la date est toujours celle du serveur.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke insert, update on public.kudos from anon';
  end if;
end $$;
revoke insert, update on public.kudos from authenticated;
grant insert (workout_id, user_id) on public.kudos to authenticated;
update public.kudos set created_at = now() where created_at > now();
