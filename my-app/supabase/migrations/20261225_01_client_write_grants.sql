-- migrate: phase=post
begin;

drop policy if exists "Org staff can update org certificates" on public.certificates;
drop policy if exists "Students can insert own certificates in org" on public.certificates;
revoke insert, update, delete, truncate on public.certificates from anon, authenticated;

drop policy if exists vcs_update_staff on public.verifiable_credentials;
revoke insert, update, delete, truncate on public.verifiable_credentials from anon, authenticated;

drop policy if exists "certificates_owner_insert" on storage.objects;
drop policy if exists "certificates_owner_update" on storage.objects;
drop policy if exists "certificates_owner_delete" on storage.objects;

create or replace function public.vc_require_verified_certificate()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cert_status text;
begin
  if new.status is distinct from 'active' or new.certificate_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'active' then
    return new;
  end if;
  -- The row lock makes a concurrent revert either finish first (seen here) or wait and revoke this row.
  select verification_status into cert_status
  from public.certificates where id = new.certificate_id for share;
  if cert_status is distinct from 'verified' then
    raise exception 'certificate is not verified' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.vc_require_verified_certificate() from public, anon, authenticated;

-- Fires after trg_vc_before_write (alphabetical order), which fills certificate_id.
drop trigger if exists trg_vc_require_verified on public.verifiable_credentials;
create trigger trg_vc_require_verified before insert or update of status on public.verifiable_credentials
  for each row execute function public.vc_require_verified_certificate();

commit;
