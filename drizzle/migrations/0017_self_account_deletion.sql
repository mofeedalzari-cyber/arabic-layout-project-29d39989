CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF current_setting('app.self_account_deletion', true) = 'on'
     AND NEW.id = auth.uid() AND NEW.is_active = false
     AND NEW.network_id IS NOT DISTINCT FROM OLD.network_id THEN
    RETURN NEW;
  END IF;
  IF NEW.id = auth.uid() AND NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      RAISE EXCEPTION 'FORBIDDEN: cannot change is_active on own profile';
    END IF;
    IF NEW.network_id IS DISTINCT FROM OLD.network_id THEN
      RAISE EXCEPTION 'FORBIDDEN: cannot change network_id on own profile';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.delete_my_account(_password text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $$
DECLARE v_uid uuid := auth.uid(); v_hash text; v_username text;
BEGIN
  IF v_uid IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'not_signed_in'); END IF;
  IF public.has_role(v_uid, 'admin') OR public.has_role(v_uid, 'superadmin') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'owner_account');
  END IF;
  SELECT encrypted_password INTO v_hash FROM auth.users WHERE id = v_uid;
  IF v_hash IS NULL OR _password IS NULL OR extensions.crypt(_password, v_hash) <> v_hash THEN
    RETURN jsonb_build_object('ok', false, 'error', 'wrong_password');
  END IF;
  SELECT username INTO v_username FROM public.profiles WHERE id = v_uid;
  PERFORM set_config('app.self_account_deletion', 'on', true);
  UPDATE public.profiles SET is_active = false, full_name = 'حساب محذوف', phone = NULL WHERE id = v_uid;
  DELETE FROM public.device_tokens WHERE user_id = v_uid;
  UPDATE auth.users SET banned_until = 'infinity' WHERE id = v_uid;
  INSERT INTO public.logs(user_id, actor_username, action, entity, entity_id)
    VALUES (v_uid, v_username, 'account_self_deleted', 'profile', v_uid);
  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.delete_my_account(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account(text) TO authenticated;