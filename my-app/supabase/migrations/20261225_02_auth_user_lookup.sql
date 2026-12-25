-- Finds an auth user id by email in one indexed query. Service role only.
begin;

create or replace function public.auth_user_id_by_email(p_email text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  -- Auth stores addresses in lower case
  select u.id
    from auth.users u
   where u.email = lower(btrim(p_email))
   limit 1
$$;

revoke all on function public.auth_user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.auth_user_id_by_email(text) to service_role;

commit;
