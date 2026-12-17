-- Droits explicites pour l'API (les nouveaux projets Supabase n'en donnent plus par défaut),
-- création des profils manquants, et droit de créer son propre profil.

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles, public.workouts, public.workout_exercises, public.exercise_sets
  to authenticated;
grant execute on function public.save_workout(jsonb) to authenticated;

-- Comptes créés avant la migration initiale : on leur crée un profil.
insert into public.profiles (id, display_name)
select u.id, coalesce(u.raw_user_meta_data ->> 'full_name', split_part(u.email, '@', 1), '')
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);

drop policy if exists "profil : création perso" on public.profiles;
create policy "profil : création perso" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
