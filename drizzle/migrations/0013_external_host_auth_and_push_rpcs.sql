
-- 1) Atomic, self-contained sign-in check (no service role needed by the web server)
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
  usr record;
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
      -- legacy behaviour: identifiers that contain a phone number resolve by phone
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

  -- serialise concurrent attempts for the same account
  PERFORM pg_advisory_xact_lock(hashtextextended('karti-login:' || guard_key, 0));

  SELECT * INTO att FROM public.login_attempts WHERE phone_key = guard_key FOR UPDATE;
  IF att.phone_key IS NOT NULL AND att.locked_until IS NOT NULL AND att.locked_until > now() THEN
    RETURN jsonb_build_object('status', 'locked',
      'retry_after', greatest(1, ceil(extract(epoch FROM (att.locked_until - now())))::int));
  END IF;

  IF login_name IS NOT NULL THEN
    SELECT u.id, u.email, u.encrypted_password, u.banned_until INTO usr
      FROM auth.users u
     WHERE u.email = regexp_replace(lower(login_name), '[^a-z0-9._-]', '', 'g') || '@wificards.local'
       AND u.deleted_at IS NULL
     LIMIT 1;
  END IF;

  IF usr.id IS NOT NULL AND coalesce(usr.encrypted_password, '') <> '' THEN
    pw_ok := extensions.crypt(_password, usr.encrypted_password) = usr.encrypted_password;
  ELSE
    -- equalise timing for unknown accounts
    PERFORM extensions.crypt(_password, extensions.gen_salt('bf', 10));
  END IF;

  IF NOT pw_ok OR (usr.banned_until IS NOT NULL AND usr.banned_until > now()) THEN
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
     WHERE r.user_id = usr.id
       AND (r.role = 'superadmin'::public.app_role OR r.role::text = _account_type)
  ) INTO allowed;
  IF NOT allowed THEN
    RETURN jsonb_build_object('status', 'wrong_role');
  END IF;

  RETURN jsonb_build_object('status', 'ok', 'email', usr.email);
END;
$$;

REVOKE ALL ON FUNCTION public.login_attempt(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.login_attempt(text, text, text) TO anon, authenticated, service_role;

-- Nobody outside the database may read or clear lockouts directly any more.
REVOKE EXECUTE ON FUNCTION public.login_guard_check(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.login_guard_record(text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.login_guard_check(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.login_guard_record(text, boolean) TO service_role;

-- 2) Who may a signed-in user notify?
CREATE OR REPLACE FUNCTION public.can_notify_user(_target uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND _target IS NOT NULL AND (
    _target = auth.uid()
    OR public.has_role(auth.uid(), 'superadmin')
    OR EXISTS (SELECT 1 FROM public.profiles t JOIN public.profiles me ON me.id = auth.uid()
                WHERE t.id = _target AND t.network_id IS NOT NULL AND t.network_id = me.network_id)
    OR EXISTS (SELECT 1 FROM public.networks n JOIN public.profiles t ON t.network_id = n.id
                WHERE n.owner_id = auth.uid() AND t.id = _target)
    OR EXISTS (SELECT 1 FROM public.networks n JOIN public.profiles me ON me.network_id = n.id
                WHERE n.owner_id = _target AND me.id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.join_requests jr
                WHERE jr.agent_id = auth.uid() AND jr.status = 'PENDING'
                  AND (EXISTS (SELECT 1 FROM public.networks n WHERE n.id = jr.network_id AND n.owner_id = _target)
                       OR EXISTS (SELECT 1 FROM public.profiles t WHERE t.id = _target AND t.network_id = jr.network_id)))
    OR EXISTS (SELECT 1 FROM public.join_requests jr
                WHERE jr.agent_id = _target
                  AND (EXISTS (SELECT 1 FROM public.networks n WHERE n.id = jr.network_id AND n.owner_id = auth.uid())
                       OR (public.has_role(auth.uid(), 'admin')
                           AND EXISTS (SELECT 1 FROM public.profiles me WHERE me.id = auth.uid() AND me.network_id = jr.network_id))))
  );
$$;
REVOKE ALL ON FUNCTION public.can_notify_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_notify_user(uuid) TO authenticated, service_role;

-- 3) Save notifications for allowed targets and return unread counts for badges
CREATE OR REPLACE FUNCTION public.enqueue_user_notifications(
  _user_ids uuid[], _network_id uuid, _kind text, _title text, _body text,
  _path text, _tag text, _dedupe_key text)
RETURNS TABLE(user_id uuid, notification_id uuid, unread_count integer)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  t uuid;
  nid uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF coalesce(array_length(_user_ids, 1), 0) > 500 THEN RAISE EXCEPTION 'TOO_MANY_TARGETS'; END IF;
  FOREACH t IN ARRAY coalesce(_user_ids, ARRAY[]::uuid[]) LOOP
    CONTINUE WHEN NOT public.can_notify_user(t);
    nid := NULL;
    INSERT INTO public.user_notifications(user_id, network_id, kind, title, body, path, tag, dedupe_key)
    VALUES (t, _network_id, left(coalesce(_kind, 'general'), 60), left(coalesce(_title, ''), 120),
            left(coalesce(_body, ''), 500), left(coalesce(_path, '/app'), 300), left(_tag, 120), left(_dedupe_key, 200))
    ON CONFLICT DO NOTHING
    RETURNING id INTO nid;
    user_id := t;
    notification_id := nid;
    SELECT count(*)::int INTO unread_count FROM public.user_notifications un
     WHERE un.user_id = t AND un.is_read = false;
    RETURN NEXT;
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.enqueue_user_notifications(uuid[], uuid, text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.enqueue_user_notifications(uuid[], uuid, text, text, text, text, text, text) TO authenticated, service_role;

-- 4) Targets for a new join request: the caller's own latest pending request only
CREATE OR REPLACE FUNCTION public.join_request_push_targets()
RETURNS TABLE(request_id uuid, network_id uuid, agent_full_name text, agent_username text, user_id uuid, token text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH req AS (
    SELECT jr.id, jr.network_id, jr.agent_full_name, jr.agent_username
      FROM public.join_requests jr
     WHERE jr.agent_id = auth.uid() AND jr.status = 'PENDING' AND jr.network_id IS NOT NULL
     ORDER BY jr.requested_at DESC LIMIT 1
  ), admins AS (
    SELECT DISTINCT p.id
      FROM req
      JOIN public.profiles p ON p.network_id = req.network_id
           OR EXISTS (SELECT 1 FROM public.networks n WHERE n.id = req.network_id AND n.owner_id = p.id)
      JOIN public.user_roles ur ON ur.user_id = p.id AND ur.role = 'admin'
  )
  SELECT req.id, req.network_id, req.agent_full_name, req.agent_username, a.id, dt.token
    FROM req
    LEFT JOIN admins a ON true
    LEFT JOIN public.device_tokens dt ON dt.user_id = a.id;
$$;
REVOKE ALL ON FUNCTION public.join_request_push_targets() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_request_push_targets() TO authenticated, service_role;

-- 5) Remove device tokens Firebase reported as UNREGISTERED, only for notifiable users
CREATE OR REPLACE FUNCTION public.delete_stale_device_tokens(_tokens text[])
RETURNS integer
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE n integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED'; END IF;
  IF coalesce(array_length(_tokens, 1), 0) = 0 THEN RETURN 0; END IF;
  IF array_length(_tokens, 1) > 1000 THEN RAISE EXCEPTION 'TOO_MANY_TOKENS'; END IF;
  DELETE FROM public.device_tokens dt
   WHERE dt.token = ANY(_tokens) AND public.can_notify_user(dt.user_id);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;
REVOKE ALL ON FUNCTION public.delete_stale_device_tokens(text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_stale_device_tokens(text[]) TO authenticated, service_role;

-- 6) Full network backup for the app admin only
CREATE OR REPLACE FUNCTION public.superadmin_export_network(_network_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  net jsonb;
  result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'superadmin') THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;
  SELECT to_jsonb(n) INTO net FROM public.networks n WHERE n.id = _network_id;
  IF net IS NULL THEN RAISE EXCEPTION 'NETWORK_NOT_FOUND'; END IF;

  SELECT jsonb_build_object(
    'network', net,
    'packages', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM public.packages x WHERE x.network_id = _network_id), '[]'::jsonb),
    'cards', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM public.cards x WHERE x.network_id = _network_id), '[]'::jsonb),
    'sales', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM public.sales x WHERE x.network_id = _network_id), '[]'::jsonb),
    'card_requests', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM public.card_requests x WHERE x.network_id = _network_id), '[]'::jsonb),
    'request_payments', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM public.request_payments x
        WHERE x.request_id IN (SELECT r.id FROM public.card_requests r WHERE r.network_id = _network_id)), '[]'::jsonb),
    'join_requests', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM public.join_requests x WHERE x.network_id = _network_id), '[]'::jsonb),
    'profiles', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM public.profiles x WHERE x.network_id = _network_id), '[]'::jsonb),
    'user_roles', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM public.user_roles x
        WHERE x.user_id IN (SELECT p.id FROM public.profiles p WHERE p.network_id = _network_id)), '[]'::jsonb),
    'customers', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM public.customers x WHERE x.network_id = _network_id), '[]'::jsonb),
    'customer_payments', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM public.customer_payments x
        WHERE x.customer_id IN (SELECT c.id FROM public.customers c WHERE c.network_id = _network_id)), '[]'::jsonb),
    'mikrotiks', coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM public.mikrotiks x WHERE x.network_id = _network_id), '[]'::jsonb)
  ) INTO result;
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.superadmin_export_network(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.superadmin_export_network(uuid) TO authenticated, service_role;
