-- FocusBro : jours actifs de chaque inscrit (heure de Paris), pour les calendriers du classement.
-- Ne renvoie que le jour et le type (muscu / cardio), pas le détail des séances.
create function public.activity_days(since timestamptz)
returns table (user_id uuid, day date, muscu boolean, cardio boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select w.user_id,
    (w.performed_at at time zone 'Europe/Paris')::date,
    bool_or(w.category = 'muscu'),
    bool_or(w.category = 'cardio')
  from public.workouts w
  where auth.uid() is not null and w.performed_at >= since and w.performed_at <= now()
  group by 1, 2;
$$;

revoke execute on function public.activity_days(timestamptz) from public;
grant execute on function public.activity_days(timestamptz) to authenticated;
