-- 1. Tighten app_flags SELECT policy (remove USING (true))
DROP POLICY IF EXISTS "app_flags_read" ON public.app_flags;
CREATE POLICY "app_flags_read"
  ON public.app_flags
  FOR SELECT
  TO authenticated
  USING (
    public.is_active_user((SELECT auth.uid()))
    AND (
      public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
      OR public.has_role((SELECT auth.uid()), 'superadmin'::public.app_role)
    )
  );

-- 2. Bind security helper functions to auth.uid() (prevent cross-user enumeration)
--    and require admin/superadmin role in admin_network()
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT CASE
    WHEN _user_id IS NULL OR _role IS NULL THEN false
    WHEN auth.uid() IS NOT NULL
         AND _user_id IS DISTINCT FROM auth.uid()
         AND NOT EXISTS (
           SELECT 1 FROM public.user_roles
           WHERE user_id = auth.uid() AND role = 'superadmin'::public.app_role
         ) THEN false
    ELSE EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = _user_id AND role = _role
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.is_superadmin(_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT CASE
    WHEN _uid IS NULL THEN false
    WHEN auth.uid() IS NOT NULL
         AND _uid IS DISTINCT FROM auth.uid()
         AND NOT EXISTS (
           SELECT 1 FROM public.user_roles
           WHERE user_id = auth.uid() AND role = 'superadmin'::public.app_role
         ) THEN false
    ELSE EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = _uid AND role = 'superadmin'::public.app_role
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.is_active_user(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT CASE
    WHEN _user_id IS NULL THEN false
    WHEN auth.uid() IS NOT NULL
         AND _user_id IS DISTINCT FROM auth.uid()
         AND NOT EXISTS (
           SELECT 1 FROM public.user_roles
           WHERE user_id = auth.uid() AND role = 'superadmin'::public.app_role
         ) THEN false
    ELSE COALESCE((SELECT p.is_active FROM public.profiles p WHERE p.id = _user_id), false)
  END;
$$;

CREATE OR REPLACE FUNCTION public.admin_network(_uid uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT CASE
    WHEN _uid IS NULL THEN NULL::uuid
    WHEN auth.uid() IS NOT NULL
         AND _uid IS DISTINCT FROM auth.uid()
         AND NOT EXISTS (
           SELECT 1 FROM public.user_roles
           WHERE user_id = auth.uid() AND role = 'superadmin'::public.app_role
         ) THEN NULL::uuid
    WHEN NOT EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = _uid AND role IN ('admin'::public.app_role, 'superadmin'::public.app_role)
    ) THEN NULL::uuid
    ELSE (SELECT n.id FROM public.networks n WHERE n.owner_id = _uid LIMIT 1)
  END;
$$;

-- Update admin_delete_agent to check target agent role directly in user_roles
CREATE OR REPLACE FUNCTION public.admin_delete_agent(_agent_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_net uuid := public.admin_network(v_uid);
  v_agent record;
  v_returned_cards int := 0;
  v_sales_preserved int := 0;
  v_roles_deleted int := 0;
  v_profile_deleted int := 0;
  v_auth_deleted int := 0;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF v_net IS NULL OR NOT public.has_role(v_uid, 'admin'::public.app_role) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF _agent_id IS NULL THEN RAISE EXCEPTION 'AGENT_ID_REQUIRED'; END IF;
  IF _agent_id = v_uid THEN RAISE EXCEPTION 'CANNOT_DELETE_SELF'; END IF;

  SELECT p.id, p.username, p.full_name, p.network_id
  INTO v_agent
  FROM public.profiles p
  WHERE p.id = _agent_id
  FOR UPDATE;

  IF NOT FOUND OR v_agent.network_id IS DISTINCT FROM v_net THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _agent_id AND role = 'agent'::public.app_role
  ) THEN
    RAISE EXCEPTION 'NOT_AGENT';
  END IF;

  WITH returned AS (
    UPDATE public.cards
    SET status = 'AVAILABLE', assigned_to = NULL, assigned_at = NULL
    WHERE assigned_to = _agent_id
      AND network_id = v_net
      AND status = 'ASSIGNED'
    RETURNING id
  )
  SELECT count(*)::int INTO v_returned_cards FROM returned;

  WITH preserved AS (
    UPDATE public.sales
    SET agent_id = NULL
    WHERE agent_id = _agent_id
      AND network_id = v_net
    RETURNING id
  )
  SELECT count(*)::int INTO v_sales_preserved FROM preserved;

  DELETE FROM public.user_roles WHERE user_id = _agent_id;
  GET DIAGNOSTICS v_roles_deleted = ROW_COUNT;

  DELETE FROM public.profiles WHERE id = _agent_id;
  GET DIAGNOSTICS v_profile_deleted = ROW_COUNT;

  DELETE FROM auth.users WHERE id = _agent_id;
  GET DIAGNOSTICS v_auth_deleted = ROW_COUNT;

  INSERT INTO public.logs (user_id, action, entity, entity_id, metadata)
  VALUES (
    v_uid,
    'DELETE_AGENT',
    'profile',
    _agent_id,
    jsonb_build_object(
      'username', v_agent.username,
      'full_name', v_agent.full_name,
      'network_id', v_net,
      'returned_cards', v_returned_cards,
      'sales_preserved', v_sales_preserved,
      'roles_deleted', v_roles_deleted,
      'profile_deleted', v_profile_deleted,
      'auth_deleted', v_auth_deleted
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'returned_cards', v_returned_cards,
    'sales_preserved', v_sales_preserved,
    'auth_deleted', v_auth_deleted
  );
END;
$function$;

-- 3. Tighten networks write RLS policies to require admin or superadmin role
DROP POLICY IF EXISTS "networks owner insert" ON public.networks;
CREATE POLICY "networks owner insert"
  ON public.networks
  FOR INSERT
  TO authenticated
  WITH CHECK (
    owner_id = (SELECT auth.uid())
    AND (
      public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
      OR public.is_superadmin((SELECT auth.uid()))
    )
  );

DROP POLICY IF EXISTS "networks owner update" ON public.networks;
CREATE POLICY "networks owner update"
  ON public.networks
  FOR UPDATE
  TO authenticated
  USING (
    owner_id = (SELECT auth.uid())
    AND (
      public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
      OR public.is_superadmin((SELECT auth.uid()))
    )
  )
  WITH CHECK (
    owner_id = (SELECT auth.uid())
    AND (
      public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
      OR public.is_superadmin((SELECT auth.uid()))
    )
  );

DROP POLICY IF EXISTS "networks owner delete" ON public.networks;
CREATE POLICY "networks owner delete"
  ON public.networks
  FOR DELETE
  TO authenticated
  USING (
    owner_id = (SELECT auth.uid())
    AND (
      public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
      OR public.is_superadmin((SELECT auth.uid()))
    )
  );

-- 4. Explicit admin role checks on privileged admin RPCs
CREATE OR REPLACE FUNCTION public.admin_delete_network(_network_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL
     OR NOT (public.has_role(v_uid, 'admin'::public.app_role) OR public.is_superadmin(v_uid))
     OR NOT EXISTS (SELECT 1 FROM public.networks WHERE id = _network_id AND owner_id = v_uid) THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;
  DELETE FROM public.networks WHERE id = _network_id;
  INSERT INTO public.logs (user_id, action, entity, entity_id)
  VALUES (v_uid, 'DELETE_NETWORK', 'network', _network_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_wipe_database()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_net uuid := public.admin_network(v_uid);
  v_deleted jsonb := '{}'::jsonb;
  v_c int;
  v_agent_ids uuid[];
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin'::public.app_role) OR v_net IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  SELECT COALESCE(array_agg(id), ARRAY[]::uuid[]) INTO v_agent_ids
  FROM public.profiles WHERE network_id = v_net AND id <> v_uid;

  WITH d AS (DELETE FROM public.request_payments rp
    USING public.card_requests cr
    WHERE rp.request_id = cr.id AND cr.network_id = v_net RETURNING rp.id)
    SELECT count(*) INTO v_c FROM d;
  v_deleted := v_deleted || jsonb_build_object('request_payments', v_c);

  DELETE FROM public.sales WHERE network_id = v_net;
  GET DIAGNOSTICS v_c = ROW_COUNT;
  v_deleted := v_deleted || jsonb_build_object('sales', v_c);

  DELETE FROM public.card_requests WHERE network_id = v_net;
  GET DIAGNOSTICS v_c = ROW_COUNT;
  v_deleted := v_deleted || jsonb_build_object('card_requests', v_c);

  DELETE FROM public.cards WHERE network_id = v_net;
  GET DIAGNOSTICS v_c = ROW_COUNT;
  v_deleted := v_deleted || jsonb_build_object('cards', v_c);

  DELETE FROM public.packages WHERE network_id = v_net;
  GET DIAGNOSTICS v_c = ROW_COUNT;
  v_deleted := v_deleted || jsonb_build_object('packages', v_c);

  DELETE FROM public.join_requests WHERE network_id = v_net;
  GET DIAGNOSTICS v_c = ROW_COUNT;
  v_deleted := v_deleted || jsonb_build_object('join_requests', v_c);

  DELETE FROM public.logs WHERE user_id = ANY(v_agent_ids);
  GET DIAGNOSTICS v_c = ROW_COUNT;
  v_deleted := v_deleted || jsonb_build_object('logs', v_c);

  UPDATE public.profiles SET network_id = NULL WHERE id = ANY(v_agent_ids);

  DELETE FROM public.user_roles WHERE user_id = ANY(v_agent_ids);
  DELETE FROM public.profiles WHERE id = ANY(v_agent_ids);
  GET DIAGNOSTICS v_c = ROW_COUNT;
  v_deleted := v_deleted || jsonb_build_object('agents_deleted', v_c);

  DELETE FROM auth.users WHERE id = ANY(v_agent_ids);

  UPDATE public.profiles SET network_id = NULL WHERE id = v_uid;
  DELETE FROM public.networks WHERE id = v_net;
  GET DIAGNOSTICS v_c = ROW_COUNT;
  v_deleted := v_deleted || jsonb_build_object('network_deleted', v_c);

  INSERT INTO public.logs (user_id, action, entity, entity_id, metadata)
  VALUES (v_uid, 'WIPE_NETWORK', 'network', v_net, v_deleted);

  RETURN v_deleted;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_transfer_customer(_customer_id uuid, _to_agent uuid)
RETURNS TABLE(moved_cards integer, moved_sales integer, amount numeric)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_net uuid := public.admin_network(v_uid);
  v_actor text;
  v_to_username text;
  v_to_fullname text;
  v_from_username text;
  v_to_net uuid;
  v_cust RECORD;
  v_dup RECORD;
  v_ids uuid[];
  v_moved int := 0;
  v_amount numeric := 0;
  v_sales int := 0;
  v_pays int := 0;
  v_merged int := 0;
  v_bal numeric := 0;
  v_sales_total numeric := 0;
  v_charges numeric := 0;
  v_paid numeric := 0;
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin'::public.app_role) OR v_net IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;
  IF _to_agent IS NULL OR _customer_id IS NULL THEN RAISE EXCEPTION 'TARGET_REQUIRED'; END IF;

  SELECT username INTO v_actor FROM public.profiles WHERE id = v_uid;

  SELECT username, full_name, network_id INTO v_to_username, v_to_fullname, v_to_net
  FROM public.profiles WHERE id = _to_agent;
  IF v_to_username IS NULL OR v_to_net IS DISTINCT FROM v_net THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;

  SELECT c.* INTO v_cust FROM public.customers c
  WHERE c.id = _customer_id
    AND (c.network_id = v_net
         OR c.agent_id IN (SELECT p.id FROM public.profiles p WHERE p.network_id = v_net))
  FOR UPDATE;
  IF v_cust.id IS NULL THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;

  SELECT username INTO v_from_username FROM public.profiles WHERE id = v_cust.agent_id;

  IF v_cust.agent_id = _to_agent THEN
    RETURN QUERY SELECT 0, 0, 0::numeric; RETURN;
  END IF;

  SELECT COALESCE(SUM(s.price),0) INTO v_sales_total
  FROM public.sales s WHERE s.customer_id = _customer_id;
  SELECT COALESCE(SUM(p.amount) FILTER (WHERE p.amount > 0), 0) INTO v_paid
  FROM public.customer_payments p WHERE p.customer_id = _customer_id;
  SELECT COALESCE(SUM(-p.amount) FILTER (WHERE p.amount < 0), 0) INTO v_charges
  FROM public.customer_payments p WHERE p.customer_id = _customer_id;
  v_bal := COALESCE(v_sales_total,0) + COALESCE(v_charges,0) - COALESCE(v_paid,0);

  UPDATE public.customers
    SET agent_id = _to_agent, network_id = v_net, updated_at = now()
    WHERE id = _customer_id;

  SELECT array_agg(DISTINCT s.card_id) INTO v_ids
  FROM public.sales s
  JOIN public.cards cd ON cd.id = s.card_id
  WHERE s.customer_id = _customer_id
    AND s.network_id = v_net
    AND cd.status = 'SOLD'
    AND cd.sold_to IS DISTINCT FROM _to_agent;

  IF v_ids IS NOT NULL AND array_length(v_ids, 1) IS NOT NULL THEN
    SELECT t.moved, t.amount INTO v_moved, v_amount
    FROM public.admin_transfer_sold_cards(v_ids, _to_agent, _customer_id) t;
  END IF;

  UPDATE public.sales
    SET agent_id = _to_agent,
        agent_username = v_to_username,
        agent_full_name = COALESCE(v_to_fullname, agent_full_name)
    WHERE customer_id = _customer_id
      AND network_id = v_net
      AND agent_id IS DISTINCT FROM _to_agent;
  GET DIAGNOSTICS v_sales = ROW_COUNT;

  UPDATE public.customer_payments
    SET agent_id = _to_agent, network_id = v_net
    WHERE customer_id = _customer_id;
  GET DIAGNOSTICS v_pays = ROW_COUNT;

  FOR v_dup IN
    SELECT d.id FROM public.customers d
    WHERE d.agent_id = _to_agent
      AND d.id <> _customer_id
      AND lower(trim(d.name)) = lower(trim(v_cust.name))
      AND (regexp_replace(COALESCE(d.whatsapp,''), '\D', '', 'g')
             = regexp_replace(COALESCE(v_cust.whatsapp,''), '\D', '', 'g')
           OR NULLIF(regexp_replace(COALESCE(d.whatsapp,''), '\D', '', 'g'), '') IS NULL)
  LOOP
    UPDATE public.sales SET customer_id = _customer_id WHERE customer_id = v_dup.id;
    UPDATE public.customer_payments
      SET customer_id = _customer_id, agent_id = _to_agent, network_id = v_net
      WHERE customer_id = v_dup.id;
    DELETE FROM public.customers WHERE id = v_dup.id;
    v_merged := v_merged + 1;
  END LOOP;

  INSERT INTO public.logs (user_id, actor_username, action, entity, entity_id, metadata)
  VALUES (v_uid, v_actor, 'TRANSFER_CUSTOMER', 'customers', _customer_id,
          jsonb_build_object(
            'customer_name', v_cust.name,
            'customer_whatsapp', v_cust.whatsapp,
            'from_agent', v_cust.agent_id,
            'from_agent_username', v_from_username,
            'to_agent', _to_agent,
            'to_agent_username', v_to_username,
            'to_agent_full_name', v_to_fullname,
            'balance', COALESCE(v_bal,0),
            'sales_total', COALESCE(v_sales_total,0),
            'charges', COALESCE(v_charges,0),
            'paid', COALESCE(v_paid,0),
            'moved_sales', COALESCE(v_sales,0),
            'moved_cards', COALESCE(v_moved,0),
            'moved_payments', COALESCE(v_pays,0),
            'merged_duplicates', COALESCE(v_merged,0),
            'cards_amount', COALESCE(v_amount,0),
            'network_id', v_net,
            'transferred_at', now()
          ));

  RETURN QUERY SELECT COALESCE(v_moved,0), COALESCE(v_moved,0) + COALESCE(v_sales,0), COALESCE(v_amount,0);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_transfer_customer_merge(_customer_id uuid, _to_agent uuid, _merge_into uuid)
RETURNS TABLE(moved_cards integer, moved_sales integer, amount numeric)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_net uuid := public.admin_network(v_uid);
  r RECORD; v_target RECORD; s RECORD; v_from text; v_to text;
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin'::public.app_role) OR v_net IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;
  SELECT * INTO s FROM public.customers WHERE id=_customer_id;
  SELECT coalesce(nullif(full_name,''), username) INTO v_from FROM public.profiles WHERE id=s.agent_id;
  SELECT coalesce(nullif(full_name,''), username) INTO v_to FROM public.profiles WHERE id=_to_agent;
  SELECT * INTO r FROM public.admin_transfer_customer(_customer_id, _to_agent) LIMIT 1;
  IF _merge_into IS NOT NULL AND _merge_into <> _customer_id THEN
    SELECT id, name, whatsapp INTO v_target FROM public.customers WHERE id = _merge_into AND agent_id = _to_agent;
    IF v_target.id IS NOT NULL THEN
      UPDATE public.sales SET customer_id = _merge_into WHERE customer_id = _customer_id;
      UPDATE public.customer_payments SET customer_id = _merge_into, agent_id = _to_agent, network_id = v_net
        WHERE customer_id = _customer_id;
      DELETE FROM public.customers WHERE id = _customer_id;
      INSERT INTO public.logs(user_id, action, entity, entity_id, metadata)
      VALUES (v_uid,'ADMIN_MERGE_CUSTOMERS','customer',_merge_into, jsonb_build_object(
        'source',_customer_id,'source_name',s.name,'source_whatsapp',s.whatsapp,
        'source_agent_id',s.agent_id,'source_agent_name',v_from,
        'target_name',v_target.name,'target_whatsapp',v_target.whatsapp,'agent_id',_to_agent,'agent_name',v_to));
    END IF;
  END IF;
  RETURN QUERY SELECT r.moved_cards, r.moved_sales, r.amount;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_settle_customer_via_agent(_customer_id uuid, _amount numeric DEFAULT NULL::numeric, _note text DEFAULT NULL::text)
RETURNS TABLE(customer_paid numeric, customer_balance numeric, agent_applied numeric, agent_remaining_debt numeric)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_net uuid := public.admin_network(v_uid);
  v_agent uuid;
  v_bal numeric := 0;
  v_amount numeric;
  v_note text;
  v_applied numeric := 0;
  v_remaining numeric := 0;
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin'::public.app_role) OR v_net IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  SELECT c.agent_id INTO v_agent
  FROM public.customers c
  WHERE c.id = _customer_id
    AND (c.network_id = v_net
         OR c.agent_id IN (SELECT p.id FROM public.profiles p WHERE p.network_id = v_net));
  IF v_agent IS NULL THEN RAISE EXCEPTION 'CUSTOMER_NOT_IN_NETWORK'; END IF;

  SELECT GREATEST(
      COALESCE((SELECT SUM(sa.price) FROM public.sales sa WHERE sa.customer_id = _customer_id),0)
      + COALESCE((SELECT SUM(-cp.amount) FROM public.customer_payments cp WHERE cp.customer_id = _customer_id AND cp.amount < 0),0)
      - COALESCE((SELECT SUM(cp.amount) FROM public.customer_payments cp WHERE cp.customer_id = _customer_id AND cp.amount > 0),0)
    , 0)
  INTO v_bal;

  v_amount := LEAST(COALESCE(NULLIF(_amount, 0), v_bal), v_bal);
  IF v_amount IS NULL OR v_amount <= 0 THEN RAISE EXCEPTION 'NO_BALANCE'; END IF;

  v_note := COALESCE(NULLIF(trim(_note), ''), 'تسديد للمدير');

  INSERT INTO public.customer_payments (customer_id, agent_id, network_id, amount, note)
  VALUES (_customer_id, v_agent, v_net, v_amount, v_note);

  BEGIN
    SELECT sd.applied, sd.remaining_debt
    INTO v_applied, v_remaining
    FROM public.settle_agent_debt(v_agent, v_amount, v_note) sd;
  EXCEPTION WHEN OTHERS THEN
    v_applied := 0;
    v_remaining := 0;
  END;

  INSERT INTO public.logs (user_id, actor_username, action, entity, entity_id, metadata)
  VALUES (
    v_uid,
    (SELECT username FROM public.profiles WHERE id = v_uid),
    'CUSTOMER_SETTLE_VIA_AGENT',
    'customers',
    _customer_id,
    jsonb_build_object('amount', v_amount, 'agent_id', v_agent, 'agent_applied', COALESCE(v_applied,0))
  );

  RETURN QUERY SELECT v_amount, GREATEST(v_bal - v_amount, 0), COALESCE(v_applied,0), COALESCE(v_remaining,0);
END;
$function$;

-- 5. Scope package_counts to network owner, active network member, or superadmin
CREATE OR REPLACE FUNCTION public.package_counts(_network_id uuid)
RETURNS TABLE(package_id uuid, available integer, assigned integer, sold integer, my_assigned integer)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF NOT (
    public.is_superadmin(v_uid)
    OR public.admin_network(v_uid) = _network_id
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = v_uid AND p.is_active = true AND p.network_id = _network_id
    )
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  RETURN QUERY
    SELECT p.id,
      COALESCE(SUM(CASE WHEN c.status='AVAILABLE' THEN 1 ELSE 0 END),0)::int,
      COALESCE(SUM(CASE WHEN c.status='ASSIGNED' THEN 1 ELSE 0 END),0)::int,
      COALESCE(SUM(CASE WHEN c.status='SOLD' THEN 1 ELSE 0 END),0)::int,
      COALESCE(SUM(CASE WHEN c.status='ASSIGNED' AND c.assigned_to=v_uid THEN 1 ELSE 0 END),0)::int
    FROM public.packages p
    LEFT JOIN public.cards c ON c.package_id = p.id
    WHERE p.network_id = _network_id
    GROUP BY p.id;
END;
$function$;

-- 6. Restrict username_from_phone to service_role only (prevent public enumeration)
REVOKE EXECUTE ON FUNCTION public.username_from_phone(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.username_from_phone(text) TO service_role;

-- 7. Block former and deactivated agents from reading/mutating customers & customer_payments,
--    and block direct agent writes to customer_payments (must go through validated RPCs)
DROP POLICY IF EXISTS "agents manage own customers" ON public.customers;
CREATE POLICY "active agents read own customers"
  ON public.customers
  FOR SELECT
  TO authenticated
  USING (
    agent_id = (SELECT auth.uid())
    AND public.is_active_user((SELECT auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.network_id IS NOT NULL
        AND (customers.network_id IS NULL OR customers.network_id = p.network_id)
    )
  );

CREATE POLICY "active agents insert own customers"
  ON public.customers
  FOR INSERT
  TO authenticated
  WITH CHECK (
    agent_id = (SELECT auth.uid())
    AND public.is_active_user((SELECT auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.network_id IS NOT NULL
        AND (customers.network_id IS NULL OR customers.network_id = p.network_id)
    )
  );

CREATE POLICY "active agents update own customers"
  ON public.customers
  FOR UPDATE
  TO authenticated
  USING (
    agent_id = (SELECT auth.uid())
    AND public.is_active_user((SELECT auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.network_id IS NOT NULL
        AND (customers.network_id IS NULL OR customers.network_id = p.network_id)
    )
  )
  WITH CHECK (
    agent_id = (SELECT auth.uid())
    AND public.is_active_user((SELECT auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.network_id IS NOT NULL
        AND (customers.network_id IS NULL OR customers.network_id = p.network_id)
    )
  );

CREATE POLICY "active agents delete own customers"
  ON public.customers
  FOR DELETE
  TO authenticated
  USING (
    agent_id = (SELECT auth.uid())
    AND public.is_active_user((SELECT auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.network_id IS NOT NULL
        AND (customers.network_id IS NULL OR customers.network_id = p.network_id)
    )
  );

-- Prevent non-admin users from setting or changing customers.credit_limit
CREATE OR REPLACE FUNCTION public.protect_customer_credit_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_is_priv boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  v_is_priv := public.is_superadmin(v_uid)
    OR (public.has_role(v_uid, 'admin'::public.app_role) AND public.admin_network(v_uid) IS NOT NULL);

  IF NOT v_is_priv THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.credit_limit IS NOT NULL THEN
        RAISE EXCEPTION 'FORBIDDEN';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.credit_limit IS DISTINCT FROM OLD.credit_limit THEN
        RAISE EXCEPTION 'FORBIDDEN';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_protect_customer_credit_limit ON public.customers;
CREATE TRIGGER trg_protect_customer_credit_limit
  BEFORE INSERT OR UPDATE ON public.customers
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_customer_credit_limit();

-- Replace customer_payments FOR ALL agent policy with SELECT-only for active agents in network
DROP POLICY IF EXISTS "agents manage own customer payments" ON public.customer_payments;
CREATE POLICY "active agents read own customer payments"
  ON public.customer_payments
  FOR SELECT
  TO authenticated
  USING (
    agent_id = (SELECT auth.uid())
    AND public.is_active_user((SELECT auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.network_id IS NOT NULL
        AND (customer_payments.network_id IS NULL OR customer_payments.network_id = p.network_id)
    )
  );

-- Tighten record_customer_repayment to also require active status & network membership for agents
CREATE OR REPLACE FUNCTION public.record_customer_repayment(_customer_id uuid, _amount numeric, _payment_kind text, _note text DEFAULT NULL::text)
RETURNS TABLE(customer_paid numeric, customer_balance numeric, agent_applied numeric)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_customer public.customers%ROWTYPE;
  v_net uuid;
  v_admin boolean := false;
  v_agent_net uuid;
  v_sales numeric;
  v_charges numeric;
  v_paid numeric;
  v_category_paid numeric;
  v_balance numeric;
  v_applied numeric := 0;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF NOT public.is_active_user(v_uid) THEN RAISE EXCEPTION 'ACCOUNT_INACTIVE'; END IF;
  IF _payment_kind IS NULL OR _payment_kind NOT IN ('SALE','ADDED') THEN RAISE EXCEPTION 'INVALID_PAYMENT_KIND'; END IF;
  IF _amount IS NULL OR _amount <= 0 OR _amount::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'INVALID_AMOUNT'; END IF;
  SELECT * INTO v_customer FROM public.customers WHERE id = _customer_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF v_customer.agent_id = v_uid THEN
    SELECT p.network_id INTO v_agent_net FROM public.profiles p WHERE p.id = v_uid;
    IF v_agent_net IS NULL OR (v_customer.network_id IS NOT NULL AND v_customer.network_id <> v_agent_net) THEN
      RAISE EXCEPTION 'FORBIDDEN';
    END IF;
  ELSE
    v_net := public.admin_network(v_uid);
    v_admin := public.has_role(v_uid, 'admin'::public.app_role) AND v_net IS NOT NULL;
    IF NOT v_admin OR NOT (COALESCE(v_customer.network_id = v_net, false) OR EXISTS (SELECT 1 FROM public.profiles WHERE id = v_customer.agent_id AND network_id = v_net)) THEN
      RAISE EXCEPTION 'FORBIDDEN';
    END IF;
  END IF;
  SELECT COALESCE(SUM(price),0) INTO v_sales FROM public.sales WHERE customer_id = _customer_id;
  SELECT COALESCE(SUM(-amount) FILTER (WHERE amount < 0),0), COALESCE(SUM(amount) FILTER (WHERE amount > 0),0), COALESCE(SUM(amount) FILTER (WHERE amount > 0 AND payment_kind = _payment_kind),0)
    INTO v_charges, v_paid, v_category_paid FROM public.customer_payments WHERE customer_id = _customer_id;
  v_balance := GREATEST(v_sales + v_charges - v_paid,0);
  IF _amount > v_balance OR _amount > GREATEST((CASE WHEN _payment_kind = 'SALE' THEN v_sales ELSE v_charges END) - v_category_paid,0) THEN RAISE EXCEPTION 'PAYMENT_EXCEEDS_BALANCE'; END IF;
  INSERT INTO public.customer_payments(customer_id, agent_id, network_id, amount, note, payment_kind)
    VALUES (_customer_id, v_customer.agent_id, COALESCE(v_customer.network_id, (SELECT network_id FROM public.profiles WHERE id = v_customer.agent_id)), _amount, NULLIF(trim(_note),''), _payment_kind);
  IF v_admin AND _payment_kind = 'SALE' THEN
    SELECT sd.applied INTO v_applied FROM public.settle_agent_debt(v_customer.agent_id, _amount, COALESCE(NULLIF(trim(_note),''),'تسديد للمدير')) sd;
  END IF;
  RETURN QUERY SELECT _amount, v_balance - _amount, COALESCE(v_applied,0);
END;
$function$;

-- Validated RPC for adding a customer charge (negative amount) with credit limit enforcement
CREATE OR REPLACE FUNCTION public.record_customer_charge(_customer_id uuid, _amount numeric, _note text DEFAULT NULL::text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_customer public.customers%ROWTYPE;
  v_agent_net uuid;
  v_bal numeric := 0;
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF NOT public.is_active_user(v_uid) THEN RAISE EXCEPTION 'ACCOUNT_INACTIVE'; END IF;
  IF _amount IS NULL OR _amount <= 0 OR _amount::text IN ('NaN','Infinity','-Infinity') THEN
    RAISE EXCEPTION 'INVALID_AMOUNT';
  END IF;

  SELECT * INTO v_customer FROM public.customers WHERE id = _customer_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;

  SELECT p.network_id INTO v_agent_net FROM public.profiles p WHERE p.id = v_uid;
  IF v_customer.agent_id <> v_uid
     OR v_agent_net IS NULL
     OR (v_customer.network_id IS NOT NULL AND v_customer.network_id <> v_agent_net) THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  IF v_customer.credit_limit IS NOT NULL THEN
    SELECT COALESCE((SELECT SUM(price) FROM public.sales WHERE customer_id = _customer_id), 0)
         - COALESCE((SELECT SUM(amount) FROM public.customer_payments WHERE customer_id = _customer_id), 0)
      INTO v_bal;
    IF v_bal + _amount > v_customer.credit_limit THEN
      RAISE EXCEPTION 'CREDIT_LIMIT: تجاوز سقف السحب للزبون (السقف %، الرصيد الحالي %)', v_customer.credit_limit, v_bal;
    END IF;
  END IF;

  INSERT INTO public.customer_payments (customer_id, agent_id, network_id, amount, note)
  VALUES (_customer_id, v_uid, COALESCE(v_customer.network_id, v_agent_net), -ABS(_amount), NULLIF(trim(_note), ''))
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.record_customer_charge(uuid, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_customer_charge(uuid, numeric, text) TO authenticated, service_role;

-- Validated RPC for deleting a customer payment entry
CREATE OR REPLACE FUNCTION public.delete_customer_payment(_payment_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_pay public.customer_payments%ROWTYPE;
  v_agent_net uuid;
  v_admin_net uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF NOT public.is_active_user(v_uid) THEN RAISE EXCEPTION 'ACCOUNT_INACTIVE'; END IF;

  SELECT * INTO v_pay FROM public.customer_payments WHERE id = _payment_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;

  v_admin_net := public.admin_network(v_uid);
  SELECT p.network_id INTO v_agent_net FROM public.profiles p WHERE p.id = v_uid;

  IF NOT (
    (v_pay.agent_id = v_uid AND v_agent_net IS NOT NULL AND (v_pay.network_id IS NULL OR v_pay.network_id = v_agent_net))
    OR (v_admin_net IS NOT NULL AND v_pay.network_id = v_admin_net)
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  DELETE FROM public.customer_payments WHERE id = _payment_id;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.delete_customer_payment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_customer_payment(uuid) TO authenticated, service_role;

-- 8. Always derive price from official package price in record_external_sale
CREATE OR REPLACE FUNCTION public.record_external_sale(_customer_id uuid, _package_id uuid, _quantity integer, _card_number text, _unit_price numeric, _buyer_name text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_agent uuid := auth.uid();
  v_username text;
  v_agent_net uuid;
  v_network_id uuid;
  v_network_name text;
  v_package_name text;
  v_price numeric;
  v_customer_name text;
  v_qty integer := COALESCE(_quantity, 1);
  i integer;
BEGIN
  IF v_agent IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF NOT public.is_active_user(v_agent) THEN RAISE EXCEPTION 'ACCOUNT_INACTIVE'; END IF;
  IF v_qty < 1 THEN v_qty := 1; END IF;
  IF v_qty > 200 THEN RAISE EXCEPTION 'QTY_TOO_LARGE'; END IF;

  SELECT username, network_id INTO v_username, v_agent_net FROM public.profiles WHERE id = v_agent;
  IF v_username IS NULL THEN RAISE EXCEPTION 'PROFILE_NOT_FOUND'; END IF;

  SELECT p.name, p.price, p.network_id
    INTO v_package_name, v_price, v_network_id
    FROM public.packages p WHERE p.id = _package_id AND p.is_active = true;
  IF v_network_id IS NULL THEN RAISE EXCEPTION 'PACKAGE_NOT_FOUND'; END IF;

  IF v_agent_net IS DISTINCT FROM v_network_id AND public.admin_network(v_agent) IS DISTINCT FROM v_network_id THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  SELECT name INTO v_network_name FROM public.networks WHERE id = v_network_id;

  IF NOT EXISTS (
    SELECT 1 FROM public.customers
     WHERE id = _customer_id AND agent_id = v_agent
  ) THEN
    RAISE EXCEPTION 'CUSTOMER_NOT_FOUND';
  END IF;
  SELECT name INTO v_customer_name FROM public.customers WHERE id = _customer_id;

  -- Always use the authoritative package price from public.packages
  FOR i IN 1..v_qty LOOP
    INSERT INTO public.sales (
      card_id, package_id, network_id, agent_id, price,
      package_name, network_name, agent_username,
      buyer_name, customer_id, card_number, is_external
    ) VALUES (
      NULL, _package_id, v_network_id, v_agent, v_price,
      v_package_name, v_network_name, v_username,
      COALESCE(NULLIF(_buyer_name, ''), v_customer_name),
      _customer_id, NULLIF(_card_number, ''), true
    );
  END LOOP;

  RETURN v_qty;
END;
$function$;

-- 9. Enforce authoritative package pricing on card_requests INSERT and in approve_card_request
CREATE OR REPLACE FUNCTION public.enforce_card_request_price()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_pkg record;
  v_net_name text;
  v_agent_net uuid;
  v_is_admin boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  v_is_admin := public.is_superadmin(v_uid)
    OR (public.has_role(v_uid, 'admin'::public.app_role) AND public.admin_network(v_uid) IS NOT NULL);

  IF v_is_admin THEN
    RETURN NEW;
  END IF;

  SELECT p.id, p.name, p.price, p.network_id
    INTO v_pkg
    FROM public.packages p
    WHERE p.id = NEW.package_id AND p.is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'PACKAGE_NOT_FOUND';
  END IF;

  SELECT pr.network_id INTO v_agent_net FROM public.profiles pr WHERE pr.id = v_uid;
  IF v_agent_net IS NULL OR v_agent_net <> v_pkg.network_id THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  SELECT n.name INTO v_net_name FROM public.networks n WHERE n.id = v_pkg.network_id;

  NEW.agent_id := v_uid;
  NEW.network_id := v_pkg.network_id;
  NEW.package_name := v_pkg.name;
  NEW.network_name := COALESCE(v_net_name, NEW.network_name);
  NEW.status := 'PENDING';
  NEW.unit_price := v_pkg.price;
  NEW.total_value := v_pkg.price * GREATEST(COALESCE(NEW.quantity, 1), 1);
  NEW.paid_amount := 0;
  NEW.approved_quantity := NULL;
  NEW.decided_by := NULL;
  NEW.decided_at := NULL;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_enforce_card_request_price ON public.card_requests;
CREATE TRIGGER trg_enforce_card_request_price
  BEFORE INSERT ON public.card_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_card_request_price();

CREATE OR REPLACE FUNCTION public.approve_card_request(_request_id uuid)
RETURNS TABLE(approved integer, remaining integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
  v_net UUID := public.admin_network(v_uid);
  v_req RECORD;
  v_pkg_price NUMERIC;
  v_moved INT;
  v_total NUMERIC;
  v_admin_username TEXT;
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin'::public.app_role) OR v_net IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;
  SELECT * INTO v_req FROM public.card_requests WHERE id = _request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'REQUEST_NOT_FOUND'; END IF;
  IF v_req.network_id <> v_net THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF v_req.status <> 'PENDING' THEN RAISE EXCEPTION 'ALREADY_DECIDED'; END IF;

  SELECT p.price INTO v_pkg_price
  FROM public.packages p
  WHERE p.id = v_req.package_id AND p.network_id = v_net;
  IF v_pkg_price IS NULL THEN RAISE EXCEPTION 'PACKAGE_NOT_FOUND'; END IF;

  WITH picked AS (
    SELECT id FROM public.cards
      WHERE package_id = v_req.package_id AND network_id = v_net AND status='AVAILABLE'
      ORDER BY created_at ASC FOR UPDATE SKIP LOCKED LIMIT v_req.quantity
  ), upd AS (
    UPDATE public.cards c SET status='ASSIGNED', assigned_to=v_req.agent_id, assigned_at=now()
      FROM picked WHERE c.id = picked.id RETURNING c.id
  ) SELECT count(*)::int INTO v_moved FROM upd;

  v_total := v_pkg_price * v_moved;

  IF UPPER(COALESCE(v_req.payment_method,'CREDIT')) = 'CASH' THEN
    UPDATE public.card_requests
      SET status='APPROVED', approved_quantity=v_moved, decided_by=v_uid, decided_at=now(),
          unit_price = v_pkg_price, total_value = v_total, paid_amount = v_total
      WHERE id = _request_id;

    IF v_moved > 0 AND v_total > 0 THEN
      SELECT username INTO v_admin_username FROM public.profiles WHERE id = v_uid;
      INSERT INTO public.request_payments (request_id, amount, note, recorded_by, recorded_by_username)
      VALUES (_request_id, v_total, 'دفع نقدي عند الموافقة', v_uid, v_admin_username);
    END IF;
  ELSE
    UPDATE public.card_requests
      SET status='APPROVED', approved_quantity=v_moved, decided_by=v_uid, decided_at=now(),
          unit_price = v_pkg_price, total_value = v_total
      WHERE id = _request_id;
  END IF;

  INSERT INTO public.logs (user_id, action, entity, entity_id, metadata)
  VALUES (v_uid, 'APPROVE_REQUEST', 'card_request', _request_id,
          jsonb_build_object('requested', v_req.quantity, 'approved', v_moved,
                             'agent', v_req.agent_username, 'package', v_req.package_name,
                             'payment_method', v_req.payment_method));
  RETURN QUERY SELECT v_moved, GREATEST(v_req.quantity - v_moved, 0);
END;
$function$;

-- 10. Scope restore_profile_index strictly to the admin's own network (no cross-tenant usernames)
CREATE OR REPLACE FUNCTION public.restore_profile_index()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _net uuid := public.admin_network(auth.uid());
BEGIN
  IF _net IS NULL OR NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;

  RETURN jsonb_build_object(
    'network_profiles', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username,
                                          'full_name', p.full_name, 'phone', p.phone))
        FROM public.profiles p WHERE p.network_id = _net
    ), '[]'::jsonb),
    'usernames', coalesce((
      SELECT jsonb_agg(p.username)
        FROM public.profiles p
        WHERE p.network_id = _net OR p.id = auth.uid()
    ), '[]'::jsonb)
  );
END;
$function$;

-- 11. Harden restore_insert_rows: explicit column projection per table and strict network user scoping
CREATE OR REPLACE FUNCTION public.restore_insert_rows(_table text, _rows jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _net uuid := public.admin_network(_uid);
  _count integer := 0;
BEGIN
  IF _uid IS NULL OR _net IS NULL OR NOT public.has_role(_uid, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;
  IF _rows IS NULL OR jsonb_typeof(_rows) <> 'array' OR jsonb_array_length(_rows) = 0 THEN
    RETURN 0;
  END IF;

  IF _table = 'packages' THEN
    INSERT INTO public.packages (
      id, network_id, name, price, data_size, speed, validity, description,
      color, icon, sort_order, is_active, allowed_time, hotspot_profile, created_at, updated_at
    )
    SELECT
      COALESCE(x.id, gen_random_uuid()), _net, x.name, GREATEST(COALESCE(x.price, 0), 0),
      x.data_size, x.speed, x.validity, x.description,
      x.color, x.icon, COALESCE(x.sort_order, 0), COALESCE(x.is_active, true),
      x.allowed_time, x.hotspot_profile, COALESCE(x.created_at, now()), COALESCE(x.updated_at, now())
    FROM jsonb_to_recordset(_rows) AS x(
      id uuid, name text, price numeric, data_size text, speed text, validity text,
      description text, color text, icon text, sort_order integer, is_active boolean,
      allowed_time text, hotspot_profile text, created_at timestamptz, updated_at timestamptz
    );

  ELSIF _table = 'cards' THEN
    INSERT INTO public.cards (
      id, package_id, network_id, username, password, status,
      assigned_to, assigned_at, sold_to, sold_at, created_at
    )
    SELECT
      COALESCE(x.id, gen_random_uuid()), x.package_id, _net, x.username, x.password,
      CASE WHEN x.status IN ('AVAILABLE', 'ASSIGNED', 'SOLD') THEN x.status::public.card_status ELSE 'AVAILABLE'::public.card_status END,
      CASE WHEN x.assigned_to = _uid OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = x.assigned_to AND p.network_id = _net) THEN x.assigned_to ELSE NULL END,
      CASE WHEN x.assigned_to = _uid OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = x.assigned_to AND p.network_id = _net) THEN x.assigned_at ELSE NULL END,
      CASE WHEN x.sold_to = _uid OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = x.sold_to AND p.network_id = _net) THEN x.sold_to ELSE NULL END,
      CASE WHEN x.sold_to = _uid OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = x.sold_to AND p.network_id = _net) THEN x.sold_at ELSE NULL END,
      COALESCE(x.created_at, now())
    FROM jsonb_to_recordset(_rows) AS x(
      id uuid, package_id uuid, username text, password text, status text,
      assigned_to uuid, assigned_at timestamptz, sold_to uuid, sold_at timestamptz, created_at timestamptz
    )
    WHERE EXISTS (SELECT 1 FROM public.packages pk WHERE pk.id = x.package_id AND pk.network_id = _net);

  ELSIF _table = 'card_requests' THEN
    INSERT INTO public.card_requests (
      id, agent_id, agent_username, agent_full_name, package_id, network_id,
      package_name, network_name, quantity, approved_quantity, status, notes,
      reject_reason, decided_by, decided_at, payment_method, unit_price,
      total_value, paid_amount, created_at, updated_at
    )
    SELECT
      COALESCE(x.id, gen_random_uuid()), x.agent_id, x.agent_username, x.agent_full_name,
      x.package_id, _net, x.package_name, x.network_name,
      GREATEST(COALESCE(x.quantity, 1), 1), x.approved_quantity,
      COALESCE(NULLIF(x.status, ''), 'PENDING'), x.notes, x.reject_reason,
      CASE WHEN x.decided_by = _uid OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = x.decided_by AND p.network_id = _net) THEN x.decided_by ELSE NULL END,
      x.decided_at,
      CASE WHEN UPPER(COALESCE(x.payment_method, 'CREDIT')) = 'CASH' THEN 'CASH' ELSE 'CREDIT' END,
      GREATEST(COALESCE(x.unit_price, 0), 0),
      GREATEST(COALESCE(x.total_value, 0), 0),
      GREATEST(COALESCE(x.paid_amount, 0), 0),
      COALESCE(x.created_at, now()), COALESCE(x.updated_at, now())
    FROM jsonb_to_recordset(_rows) AS x(
      id uuid, agent_id uuid, agent_username text, agent_full_name text, package_id uuid,
      package_name text, network_name text, quantity integer, approved_quantity integer,
      status text, notes text, reject_reason text, decided_by uuid, decided_at timestamptz,
      payment_method text, unit_price numeric, total_value numeric, paid_amount numeric,
      created_at timestamptz, updated_at timestamptz
    )
    WHERE (x.agent_id = _uid OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = x.agent_id AND p.network_id = _net))
      AND EXISTS (SELECT 1 FROM public.packages pk WHERE pk.id = x.package_id AND pk.network_id = _net);

  ELSIF _table = 'sales' THEN
    INSERT INTO public.sales (
      id, transaction_no, card_id, package_id, network_id, agent_id, price,
      package_name, network_name, agent_username, agent_full_name, sold_at,
      buyer_name, customer_id, card_number, is_external
    )
    SELECT
      COALESCE(x.id, gen_random_uuid()),
      COALESCE(NULLIF(x.transaction_no, ''), 'TX-' || substr(gen_random_uuid()::text, 1, 8)),
      CASE WHEN EXISTS (SELECT 1 FROM public.cards cd WHERE cd.id = x.card_id AND cd.network_id = _net) THEN x.card_id ELSE NULL END,
      x.package_id, _net, x.agent_id, GREATEST(COALESCE(x.price, 0), 0),
      x.package_name, x.network_name, x.agent_username, x.agent_full_name,
      COALESCE(x.sold_at, now()), x.buyer_name,
      CASE WHEN EXISTS (SELECT 1 FROM public.customers cu WHERE cu.id = x.customer_id AND cu.network_id = _net) THEN x.customer_id ELSE NULL END,
      x.card_number, COALESCE(x.is_external, false)
    FROM jsonb_to_recordset(_rows) AS x(
      id uuid, transaction_no text, card_id uuid, package_id uuid, agent_id uuid,
      price numeric, package_name text, network_name text, agent_username text,
      agent_full_name text, sold_at timestamptz, buyer_name text, customer_id uuid,
      card_number text, is_external boolean
    )
    WHERE (x.agent_id = _uid OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = x.agent_id AND p.network_id = _net))
      AND EXISTS (SELECT 1 FROM public.packages pk WHERE pk.id = x.package_id AND pk.network_id = _net);

  ELSIF _table = 'join_requests' THEN
    INSERT INTO public.join_requests (
      id, network_id, agent_id, agent_username, agent_full_name, agent_phone,
      status, reject_reason, requested_at, decided_at, decided_by
    )
    SELECT
      COALESCE(x.id, gen_random_uuid()), _net, x.agent_id, x.agent_username,
      x.agent_full_name, x.agent_phone, COALESCE(NULLIF(x.status, ''), 'PENDING'),
      x.reject_reason, COALESCE(x.requested_at, now()), x.decided_at,
      CASE WHEN x.decided_by = _uid OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = x.decided_by AND p.network_id = _net) THEN x.decided_by ELSE NULL END
    FROM jsonb_to_recordset(_rows) AS x(
      id uuid, agent_id uuid, agent_username text, agent_full_name text, agent_phone text,
      status text, reject_reason text, requested_at timestamptz, decided_at timestamptz, decided_by uuid
    )
    WHERE x.agent_id = _uid OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = x.agent_id AND p.network_id = _net);

  ELSIF _table = 'customers' THEN
    INSERT INTO public.customers (
      id, agent_id, network_id, name, whatsapp, credit_limit, created_at, updated_at
    )
    SELECT
      COALESCE(x.id, gen_random_uuid()),
      CASE WHEN x.agent_id = _uid OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = x.agent_id AND p.network_id = _net) THEN x.agent_id ELSE _uid END,
      _net, x.name, x.whatsapp,
      CASE WHEN x.credit_limit IS NOT NULL AND x.credit_limit >= 0 THEN x.credit_limit ELSE NULL END,
      COALESCE(x.created_at, now()), COALESCE(x.updated_at, now())
    FROM jsonb_to_recordset(_rows) AS x(
      id uuid, agent_id uuid, name text, whatsapp text, credit_limit numeric,
      created_at timestamptz, updated_at timestamptz
    );

  ELSIF _table = 'mikrotiks' THEN
    INSERT INTO public.mikrotiks (
      id, network_id, name, host, username, password, port, use_https,
      notes, created_by, allow_agent_provision, created_at, updated_at
    )
    SELECT
      COALESCE(x.id, gen_random_uuid()), _net, x.name, x.host, x.username, x.password,
      COALESCE(x.port, 8728), COALESCE(x.use_https, false), x.notes,
      CASE WHEN x.created_by = _uid OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = x.created_by AND p.network_id = _net) THEN x.created_by ELSE _uid END,
      COALESCE(x.allow_agent_provision, false),
      COALESCE(x.created_at, now()), COALESCE(x.updated_at, now())
    FROM jsonb_to_recordset(_rows) AS x(
      id uuid, name text, host text, username text, password text, port integer,
      use_https boolean, notes text, created_by uuid, allow_agent_provision boolean,
      created_at timestamptz, updated_at timestamptz
    );

  ELSIF _table = 'request_payments' THEN
    INSERT INTO public.request_payments (
      id, request_id, amount, note, recorded_by, recorded_by_username, created_at
    )
    SELECT
      COALESCE(x.id, gen_random_uuid()), x.request_id, x.amount, x.note,
      CASE WHEN x.recorded_by = _uid OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = x.recorded_by AND p.network_id = _net) THEN x.recorded_by ELSE _uid END,
      x.recorded_by_username, COALESCE(x.created_at, now())
    FROM jsonb_to_recordset(_rows) AS x(
      id uuid, request_id uuid, amount numeric, note text, recorded_by uuid,
      recorded_by_username text, created_at timestamptz
    )
    WHERE x.request_id IN (SELECT id FROM public.card_requests WHERE network_id = _net)
      AND x.amount IS NOT NULL AND x.amount > 0;

  ELSIF _table = 'customer_payments' THEN
    INSERT INTO public.customer_payments (
      id, customer_id, agent_id, network_id, amount, note, payment_kind, created_at
    )
    SELECT
      COALESCE(x.id, gen_random_uuid()), x.customer_id,
      CASE WHEN x.agent_id = _uid OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = x.agent_id AND p.network_id = _net) THEN x.agent_id ELSE _uid END,
      _net, x.amount, x.note,
      CASE WHEN x.payment_kind IN ('SALE', 'ADDED') THEN x.payment_kind ELSE NULL END,
      COALESCE(x.created_at, now())
    FROM jsonb_to_recordset(_rows) AS x(
      id uuid, customer_id uuid, agent_id uuid, amount numeric, note text,
      payment_kind text, created_at timestamptz
    )
    WHERE x.customer_id IN (SELECT id FROM public.customers WHERE network_id = _net)
      AND x.amount IS NOT NULL AND x.amount <> 0;

  ELSE
    RAISE EXCEPTION 'TABLE_NOT_ALLOWED';
  END IF;

  GET DIAGNOSTICS _count = ROW_COUNT;
  RETURN _count;
END;
$function$;