CREATE OR REPLACE FUNCTION public.login_attempt(_identifier text, _password text, _account_type text)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  ident text := btrim(coalesce(_identifier, ''));
  digits text := regexp_replace(btrim(coalesce(_identifier, '')), '\D', '', 'g');
  login_name text;
  guard_key text;
  att record;
  u_id uuid;
  u_email text;
  u_hash text;
  u_banned timestamptz;
  n integer;
  lock_secs integer := 0;
  pw_ok boolean := false;
  allowed boolean := false;
BEGIN
  IF length(ident) = 0 OR length(ident) > 60
     OR coalesce(length(_password), 0) = 0 OR length(_password) > 128
     OR coalesce(_account_type, '') NOT IN ('agent', 'admin') THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  IF ident ~ '^\+?[0-9\s-]{6,20}$' THEN
    guard_key := digits;
    login_name := public.username_from_phone(digits);
  ELSIF ident ~ '^[A-Za-z0-9._-]{3,30}$' THEN
    login_name := lower(ident);
    IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE lower(p.username) = login_name) AND digits <> '' THEN
      guard_key := digits;
      login_name := public.username_from_phone(digits);
    ELSE
      SELECT regexp_replace(coalesce(p.phone, ''), '\D', '', 'g') INTO guard_key
        FROM public.profiles p WHERE lower(p.username) = login_name
        ORDER BY p.is_active DESC, p.created_at ASC LIMIT 1;
      IF coalesce(guard_key, '') = '' THEN guard_key := 'u:' || login_name; END IF;
    END IF;
  ELSE
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  IF coalesce(guard_key, '') = '' THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('karti-login:' || guard_key, 0));

  SELECT * INTO att FROM public.login_attempts WHERE phone_key = guard_key FOR UPDATE;
  IF att.phone_key IS NOT NULL AND att.locked_until IS NOT NULL AND att.locked_until > now() THEN
    RETURN jsonb_build_object('status', 'locked',
      'retry_after', greatest(1, ceil(extract(epoch FROM (att.locked_until - now())))::int));
  END IF;

  IF login_name IS NOT NULL THEN
    SELECT u.id, u.email, u.encrypted_password, u.banned_until INTO u_id, u_email, u_hash, u_banned
      FROM auth.users u
     WHERE u.email = regexp_replace(lower(login_name), '[^a-z0-9._-]', '', 'g') || '@wificards.local'
       AND u.deleted_at IS NULL
     LIMIT 1;
  END IF;

  IF u_id IS NOT NULL AND coalesce(u_hash, '') <> '' THEN
    pw_ok := extensions.crypt(_password, u_hash) = u_hash;
  ELSE
    PERFORM extensions.crypt(_password, extensions.gen_salt('bf', 10));
  END IF;

  IF NOT pw_ok OR (u_banned IS NOT NULL AND u_banned > now()) THEN
    IF att.phone_key IS NULL THEN
      INSERT INTO public.login_attempts(phone_key, attempts) VALUES (guard_key, 1)
      ON CONFLICT (phone_key) DO UPDATE SET attempts = public.login_attempts.attempts + 1, last_attempt_at = now()
      RETURNING attempts INTO n;
    ELSIF att.first_attempt_at < now() - interval '15 minutes' THEN
      UPDATE public.login_attempts
         SET attempts = 1, first_attempt_at = now(), last_attempt_at = now(), locked_until = NULL
       WHERE phone_key = guard_key;
      n := 1;
    ELSE
      n := att.attempts + 1;
      UPDATE public.login_attempts
         SET attempts = n, last_attempt_at = now(),
             locked_until = CASE WHEN n >= 5 THEN now() + interval '15 minutes' ELSE locked_until END
       WHERE phone_key = guard_key;
    END IF;
    IF n >= 5 THEN lock_secs := 900; END IF;
    INSERT INTO public.logs(action, entity, metadata)
    VALUES (CASE WHEN lock_secs > 0 THEN 'LOGIN_LOCKED' ELSE 'LOGIN_FAILED' END, 'auth',
            jsonb_build_object('key_tail', right(guard_key, 3), 'attempts', n));
    RETURN jsonb_build_object('status', CASE WHEN lock_secs > 0 THEN 'locked' ELSE 'invalid' END,
                              'retry_after', lock_secs);
  END IF;

  DELETE FROM public.login_attempts WHERE phone_key = guard_key;

  SELECT EXISTS (
    SELECT 1 FROM public.user_roles r
     WHERE r.user_id = u_id
       AND (r.role = 'superadmin'::public.app_role OR r.role::text = _account_type)
  ) INTO allowed;
  IF NOT allowed THEN
    RETURN jsonb_build_object('status', 'wrong_role');
  END IF;

  RETURN jsonb_build_object('status', 'ok', 'email', u_email);
END;
$$;
REVOKE ALL ON FUNCTION public.login_attempt(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.login_attempt(text, text, text) TO anon, authenticated, service_role;