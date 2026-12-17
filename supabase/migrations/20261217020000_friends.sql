-- FocusBro : amis, invitations, visibilité des séances, bravos.

-- ---------------------------------------------------------------------------
-- Visibilité
-- ---------------------------------------------------------------------------
create type public.workout_visibility as enum ('amis', 'prive');

alter table public.profiles
  add column default_visibility public.workout_visibility not null default 'amis';

alter table public.workouts
  add column visibility public.workout_visibility not null default 'amis';

-- Les sorties importées de Strava restent privées par défaut (conditions de l'API Strava).
update public.workouts set visibility = 'prive' where source = 'strava';

-- ---------------------------------------------------------------------------
-- Amitiés : une ligne par paire (user_a < user_b).
-- ---------------------------------------------------------------------------
create type public.friendship_status as enum ('en_attente', 'acceptee');

create table public.friendships (
  user_a uuid not null references auth.users (id) on delete cascade,
  user_b uuid not null references auth.users (id) on delete cascade,
  requested_by uuid not null references auth.users (id) on delete cascade,
  status public.friendship_status not null default 'en_attente',
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (user_a, user_b),
  check (user_a < user_b),
  check (requested_by in (user_a, user_b))
);

create index friendships_user_b_idx on public.friendships (user_b);

create table public.invites (
  code text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  inviter uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days'
);

create table public.kudos (
  workout_id uuid not null references public.workouts (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (workout_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Fonctions utilitaires (security definer : elles lisent friendships sans passer par ses règles RLS)
-- ---------------------------------------------------------------------------
create function public.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friendships f
    where f.user_a = least(a, b) and f.user_b = greatest(a, b) and f.status = 'acceptee'
  );
$$;

create function public.can_see_workout(w uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workouts x
    where x.id = w
      and (x.user_id = auth.uid() or (x.visibility = 'amis' and public.are_friends(x.user_id, auth.uid())))
  );
$$;

-- Crée (ou accepte) une amitié entre l'utilisateur courant et `other`.
create function public.link_friends(other uuid, accept boolean)
returns public.friendship_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  existing public.friendships;
  new_status public.friendship_status;
begin
  if me is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if other is null or other = me then raise exception 'ami invalide' using errcode = '22023'; end if;

  select * into existing from public.friendships where user_a = least(me, other) and user_b = greatest(me, other);

  if not found then
    new_status := case when accept then 'acceptee' else 'en_attente' end;
    insert into public.friendships (user_a, user_b, requested_by, status, accepted_at)
    values (least(me, other), greatest(me, other), me, new_status, case when accept then now() end);
    return new_status;
  end if;

  -- L'autre m'avait déjà demandé : ma demande vaut acceptation.
  if existing.status = 'en_attente' and (accept or existing.requested_by = other) then
    update public.friendships set status = 'acceptee', accepted_at = now()
    where user_a = existing.user_a and user_b = existing.user_b;
    return 'acceptee';
  end if;
  return existing.status;
end;
$$;

create function public.accept_invite(invite_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  inviter_id uuid;
begin
  select inviter into inviter_id from public.invites where code = invite_code and expires_at > now();
  if inviter_id is null then raise exception 'invitation invalide ou expirée' using errcode = 'P0002'; end if;
  if inviter_id <> auth.uid() then
    perform public.link_friends(inviter_id, true);
  end if;
  return inviter_id;
end;
$$;

create function public.request_friend(target_username text)
returns public.friendship_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  target uuid;
begin
  select id into target from public.profiles where username = lower(trim(target_username));
  if target is null then raise exception 'pseudo introuvable' using errcode = 'P0002'; end if;
  return public.link_friends(target, false);
end;
$$;

create function public.respond_friend(other uuid, accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if accept then
    update public.friendships set status = 'acceptee', accepted_at = now()
    where user_a = least(me, other) and user_b = greatest(me, other)
      and status = 'en_attente' and requested_by = other;
  else
    delete from public.friendships where user_a = least(me, other) and user_b = greatest(me, other);
  end if;
end;
$$;

-- Classement régularité de la semaine (moi + amis). Compte toutes les séances, même privées :
-- on partage la régularité, pas le détail.
create function public.weekly_board(week_start timestamptz)
returns table (user_id uuid, display_name text, username text, sessions bigint, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with people as (
    select auth.uid() as id
    union
    select case when f.user_a = auth.uid() then f.user_b else f.user_a end
    from public.friendships f
    where f.status = 'acceptee' and auth.uid() in (f.user_a, f.user_b)
  )
  select p.id, pr.display_name, pr.username,
    (select count(*) from public.workouts w
      where w.user_id = p.id and w.performed_at >= week_start and w.performed_at < week_start + interval '7 days'),
    p.id = auth.uid()
  from people p
  join public.profiles pr on pr.id = p.id
  order by 4 desc, 2;
$$;

-- Mes amis et demandes en cours, avec leur nom (sans exposer taille, poids, etc. du profil).
create function public.friends_list()
returns table (
  friend_id uuid, display_name text, username text,
  status public.friendship_status, requested_by_me boolean, since timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, pr.display_name, pr.username, f.status, f.requested_by = auth.uid(),
    coalesce(f.accepted_at, f.created_at)
  from public.friendships f
  cross join lateral (select case when f.user_a = auth.uid() then f.user_b else f.user_a end as id) o
  join public.profiles pr on pr.id = o.id
  where auth.uid() in (f.user_a, f.user_b)
  order by f.status desc, pr.display_name;
$$;

grant execute on function
  public.are_friends(uuid, uuid), public.can_see_workout(uuid), public.link_friends(uuid, boolean),
  public.accept_invite(text), public.request_friend(text), public.respond_friend(uuid, boolean),
  public.weekly_board(timestamptz), public.friends_list()
to authenticated;

-- ---------------------------------------------------------------------------
-- Règles d'accès
-- ---------------------------------------------------------------------------
alter table public.friendships enable row level security;
alter table public.invites enable row level security;
alter table public.kudos enable row level security;

grant select, delete on public.friendships to authenticated;
grant select, insert, delete on public.invites to authenticated;
grant select, insert, delete on public.kudos to authenticated;

create policy "amitiés : les miennes" on public.friendships
  for select to authenticated using ((select auth.uid()) in (user_a, user_b));
create policy "amitiés : retirer" on public.friendships
  for delete to authenticated using ((select auth.uid()) in (user_a, user_b));

create policy "invitations : les miennes" on public.invites
  for all to authenticated using (inviter = (select auth.uid())) with check (inviter = (select auth.uid()));

-- Séances partagées avec les amis.
create policy "séances : partagées aux amis" on public.workouts
  for select to authenticated using (visibility = 'amis' and public.are_friends(user_id, (select auth.uid())));
create policy "exercices : séance visible" on public.workout_exercises
  for select to authenticated using (public.can_see_workout(workout_id));
create policy "séries : séance visible" on public.exercise_sets
  for select to authenticated using (
    exists (select 1 from public.workout_exercises e where e.id = exercise_id and public.can_see_workout(e.workout_id))
  );

create policy "bravos : séances visibles" on public.kudos
  for select to authenticated using (public.can_see_workout(workout_id));
create policy "bravos : donner" on public.kudos
  for insert to authenticated with check (user_id = (select auth.uid()) and public.can_see_workout(workout_id));
create policy "bravos : retirer" on public.kudos
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- save_workout : prend en compte la visibilité (paramètre, sinon réglage du profil ;
-- les sorties Strava restent privées sauf demande explicite).
-- ---------------------------------------------------------------------------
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
  v_visibility public.workout_visibility;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  v_visibility := coalesce(
    (payload ->> 'visibility')::public.workout_visibility,
    case when v_source = 'strava' then 'prive'::public.workout_visibility end,
    (select p.default_visibility from public.profiles p where p.id = v_user),
    'amis'
  );

  insert into public.workouts (
    user_id, category, cardio_type, title, performed_at, duration_min, distance_km,
    elevation_m, avg_hr, rpe, notes, source, external_id, visibility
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
    payload ->> 'external_id',
    v_visibility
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
    notes = excluded.notes,
    -- Une ré-importation ne change pas la visibilité choisie, sauf demande explicite.
    visibility = case when payload ? 'visibility' then excluded.visibility else public.workouts.visibility end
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
