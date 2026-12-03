alter table public.sites add column name text not null default '';

grant select (name) on public.sites to authenticated;

drop function public.create_site(int, text, text, text, text, text);
drop function public.update_site(int, int, text, text, text, text, text);

create or replace function public.create_site(
  p_cms_id     int,
  p_site_url   text,
  p_auth_url   text,
  p_assets_url text,
  p_username   text,
  p_password   text,
  p_name       text default ''
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id     int;
  v_secret uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if coalesce(p_password, '') = '' then
    raise exception 'password is required';
  end if;

  insert into public.sites (cms_id, site_url, auth_url, assets_url, username, name)
  values (p_cms_id, p_site_url, p_auth_url, p_assets_url, p_username, coalesce(p_name, ''))
  returning id into v_id;

  v_secret := vault.create_secret(p_password, 'site_' || v_id || '_password', 'Password for site ' || v_id);
  update public.sites set password_secret_id = v_secret where id = v_id;

  return v_id;
end;
$$;

create or replace function public.update_site(
  p_id         int,
  p_cms_id     int,
  p_site_url   text,
  p_auth_url   text,
  p_assets_url text,
  p_username   text,
  p_password   text default null,
  p_name       text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select password_secret_id into v_secret from public.sites where id = p_id for update;
  if not found then
    raise exception 'site % not found', p_id;
  end if;

  update public.sites
     set cms_id = p_cms_id,
         site_url = p_site_url,
         auth_url = p_auth_url,
         assets_url = p_assets_url,
         username = p_username,
         name = coalesce(p_name, '')
   where id = p_id;

  if coalesce(p_password, '') <> '' then
    if v_secret is null then
      v_secret := vault.create_secret(p_password, 'site_' || p_id || '_password', 'Password for site ' || p_id);
      update public.sites set password_secret_id = v_secret where id = p_id;
    else
      perform vault.update_secret(v_secret, p_password);
    end if;
  end if;
end;
$$;

revoke all on function public.create_site(int, text, text, text, text, text, text) from public, anon;
revoke all on function public.update_site(int, int, text, text, text, text, text, text) from public, anon;
grant execute on function public.create_site(int, text, text, text, text, text, text) to authenticated;
grant execute on function public.update_site(int, int, text, text, text, text, text, text) to authenticated;
