create or replace function public.username_from_phone(_phone text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select p.username
  from public.profiles p
  where regexp_replace(coalesce(p.phone, ''), '\D', '', 'g') = regexp_replace(coalesce(_phone, ''), '\D', '', 'g')
  order by p.is_active desc, p.created_at asc, p.username asc
  limit 1;
$$;

revoke all on function public.username_from_phone(text) from public;
grant execute on function public.username_from_phone(text) to anon, authenticated;