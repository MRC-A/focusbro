-- Type de charge « temps » (gainage, chaise…) : les répétitions d'une série sont alors des secondes.
alter table public.workout_exercises drop constraint workout_exercises_load_type_check;
alter table public.workout_exercises
  add constraint workout_exercises_load_type_check check (load_type in ('barre', 'halteres', 'pdc', 'temps', 'autre'));
