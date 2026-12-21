SET local check_function_bodies = off;

DROP FUNCTION "public"."create_site"(integer, text, text, text, text, text, text);

DROP FUNCTION "public"."update_site"(integer, integer, text, text, text, text, text, text);

ALTER TABLE "public"."sites"
  DROP COLUMN "assets_url";

ALTER TABLE "public"."sites"
  DROP COLUMN "auth_url";

CREATE OR REPLACE FUNCTION public.create_site (
  p_cms_id   integer,
  p_site_url text,
  p_username text,
  p_password text,
  p_name     text    DEFAULT ''::text
)
  RETURNS integer
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
DECLARE
  v_id     int;
  v_secret uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING errcode = '42501';
  END IF;
  IF coalesce(p_password, '') = '' THEN
    RAISE EXCEPTION 'password is required';
  END IF;

  INSERT INTO public.sites (cms_id, site_url, username, name)
  VALUES (p_cms_id, p_site_url, p_username, coalesce(p_name, ''))
  RETURNING id INTO v_id;

  v_secret := vault.create_secret(p_password, 'site_' || v_id || '_password', 'Password for site ' || v_id);
  UPDATE public.sites SET password_secret_id = v_secret WHERE id = v_id;

  RETURN v_id;
END;
$function$;

REVOKE ALL ON FUNCTION "public"."create_site"(integer, text, text, text, text) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.delete_site_secret()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
BEGIN
  IF old.password_secret_id IS NOT NULL THEN
    DELETE FROM vault.secrets WHERE id = old.password_secret_id;
  END IF;
  RETURN old;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_site_password (
  p_id integer
)
  RETURNS text
  LANGUAGE sql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  SELECT ds.decrypted_secret
    FROM public.sites s
    JOIN vault.decrypted_secrets ds ON ds.id = s.password_secret_id
   WHERE s.id = p_id;
$function$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_site (
  p_id       integer,
  p_cms_id   integer,
  p_site_url text,
  p_username text,
  p_password text    DEFAULT NULL::text,
  p_name     text    DEFAULT ''::text
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
DECLARE
  v_secret uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING errcode = '42501';
  END IF;

  SELECT password_secret_id INTO v_secret FROM public.sites WHERE id = p_id FOR UPDATE;
  IF NOT found THEN
    RAISE EXCEPTION 'site % not found', p_id;
  END IF;

  UPDATE public.sites
     SET cms_id = p_cms_id,
         site_url = p_site_url,
         username = p_username,
         name = coalesce(p_name, '')
   WHERE id = p_id;

  IF coalesce(p_password, '') <> '' THEN
    IF v_secret IS NULL THEN
      v_secret := vault.create_secret(p_password, 'site_' || p_id || '_password', 'Password for site ' || p_id);
      UPDATE public.sites SET password_secret_id = v_secret WHERE id = p_id;
    ELSE
      PERFORM vault.update_secret(v_secret, p_password);
    END IF;
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION "public"."update_site"(integer, integer, text, text, text, text) FROM PUBLIC, "anon";

GRANT EXECUTE ON FUNCTION "public"."create_site"(integer, text, text, text, text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."create_site"(integer, text, text, text, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."create_site"(integer, text, text, text, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."create_site"(integer, text, text, text, text) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."update_site"(integer, integer, text, text, text, text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."update_site"(integer, integer, text, text, text, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."update_site"(integer, integer, text, text, text, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."update_site"(integer, integer, text, text, text, text) TO "service_role";
