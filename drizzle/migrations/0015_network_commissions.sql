
CREATE TABLE public.network_commission_settings (
  network_id uuid PRIMARY KEY REFERENCES public.networks(id) ON DELETE CASCADE,
  rate numeric(5,2) NOT NULL DEFAULT 5 CHECK (rate >= 0 AND rate <= 100),
  is_exempt boolean NOT NULL DEFAULT false,
  terms_accepted_at timestamptz,
  terms_rate numeric(5,2),
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.commission_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  network_id uuid NOT NULL,
  network_name text,
  sale_id uuid NOT NULL,
  entry_kind text NOT NULL CHECK (entry_kind IN ('commission','reversal','adjustment')),
  sale_amount numeric NOT NULL DEFAULT 0,
  rate numeric(5,2) NOT NULL,
  amount numeric NOT NULL,
  currency text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX commission_entries_one_commission ON public.commission_entries(sale_id) WHERE entry_kind = 'commission';
CREATE UNIQUE INDEX commission_entries_one_reversal ON public.commission_entries(sale_id) WHERE entry_kind = 'reversal';
CREATE INDEX commission_entries_network_idx ON public.commission_entries(network_id, created_at);
CREATE TABLE public.commission_settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  network_id uuid NOT NULL,
  currency text NOT NULL,
  amount numeric NOT NULL CHECK (amount > 0),
  note text,
  recorded_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX commission_settlements_network_idx ON public.commission_settlements(network_id, created_at);

GRANT SELECT ON public.network_commission_settings, public.commission_entries, public.commission_settlements TO authenticated;
GRANT ALL ON public.network_commission_settings, public.commission_entries, public.commission_settlements TO service_role;
ALTER TABLE public.network_commission_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commission_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commission_settlements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "commission settings readable by owner or superadmin" ON public.network_commission_settings
  FOR SELECT TO authenticated USING (public.is_superadmin(auth.uid()) OR network_id = public.admin_network(auth.uid()));
CREATE POLICY "commission entries readable by owner or superadmin" ON public.commission_entries
  FOR SELECT TO authenticated USING (public.is_superadmin(auth.uid()) OR network_id = public.admin_network(auth.uid()));
CREATE POLICY "commission settlements readable by owner or superadmin" ON public.commission_settlements
  FOR SELECT TO authenticated USING (public.is_superadmin(auth.uid()) OR network_id = public.admin_network(auth.uid()));

-- existing networks get the default rate (terms not yet accepted)
INSERT INTO public.network_commission_settings(network_id) SELECT id FROM public.networks ON CONFLICT DO NOTHING;

-- new networks: settings row, terms acceptance taken from the owner's signup choice
CREATE OR REPLACE FUNCTION public.commission_settings_for_new_network()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_acc boolean := false;
BEGIN
  SELECT coalesce(u.raw_user_meta_data->>'commission_terms_accepted','') = 'true' INTO v_acc
    FROM auth.users u WHERE u.id = NEW.owner_id;
  INSERT INTO public.network_commission_settings(network_id, terms_accepted_at, terms_rate)
  VALUES (NEW.id, CASE WHEN coalesce(v_acc,false) THEN now() END, CASE WHEN coalesce(v_acc,false) THEN 5 END)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_commission_settings_new_network AFTER INSERT ON public.networks
  FOR EACH ROW EXECUTE FUNCTION public.commission_settings_for_new_network();

-- commission on every completed sale (once per sale)
CREATE OR REPLACE FUNCTION public.commission_on_sale_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.network_commission_settings%ROWTYPE; v_cur text; v_name text; v_rate numeric;
BEGIN
  IF coalesce(NEW.price,0) <= 0 THEN RETURN NEW; END IF;
  SELECT * INTO s FROM public.network_commission_settings WHERE network_id = NEW.network_id;
  IF FOUND AND s.is_exempt THEN RETURN NEW; END IF;
  v_rate := coalesce(s.rate, 5);
  IF v_rate <= 0 THEN RETURN NEW; END IF;
  SELECT currency, name INTO v_cur, v_name FROM public.networks WHERE id = NEW.network_id;
  INSERT INTO public.commission_entries(network_id, network_name, sale_id, entry_kind, sale_amount, rate, amount, currency, created_at)
  VALUES (NEW.network_id, coalesce(v_name, NEW.network_name), NEW.id, 'commission', NEW.price, v_rate,
          round(NEW.price * v_rate / 100, 2), coalesce(v_cur, 'ر.س'), coalesce(NEW.sold_at, now()))
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_commission_on_sale_insert AFTER INSERT ON public.sales
  FOR EACH ROW EXECUTE FUNCTION public.commission_on_sale_insert();

-- price edits adjust the commission at the sale's original rate
CREATE OR REPLACE FUNCTION public.commission_on_sale_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.commission_entries%ROWTYPE; v_net numeric; v_diff numeric;
BEGIN
  IF NEW.price IS NOT DISTINCT FROM OLD.price THEN RETURN NEW; END IF;
  SELECT * INTO c FROM public.commission_entries WHERE sale_id = NEW.id AND entry_kind = 'commission';
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM public.commission_entries WHERE sale_id = NEW.id AND entry_kind = 'reversal') THEN RETURN NEW; END IF;
  SELECT coalesce(sum(amount),0) INTO v_net FROM public.commission_entries WHERE sale_id = NEW.id;
  v_diff := round(greatest(coalesce(NEW.price,0),0) * c.rate / 100, 2) - v_net;
  IF v_diff <> 0 THEN
    INSERT INTO public.commission_entries(network_id, network_name, sale_id, entry_kind, sale_amount, rate, amount, currency)
    VALUES (c.network_id, c.network_name, NEW.id, 'adjustment', coalesce(NEW.price,0) - coalesce(OLD.price,0), c.rate, v_diff, c.currency);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_commission_on_sale_update AFTER UPDATE OF price ON public.sales
  FOR EACH ROW EXECUTE FUNCTION public.commission_on_sale_update();

-- refunds (sale reversal/delete by its owner) reverse the commission; wipes/resets keep it owed
CREATE OR REPLACE FUNCTION public.commission_on_sale_delete()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.commission_entries%ROWTYPE; v_net numeric;
BEGIN
  IF coalesce(current_setting('app.commission_refund', true), '') <> 'on' THEN RETURN OLD; END IF;
  SELECT * INTO c FROM public.commission_entries WHERE sale_id = OLD.id AND entry_kind = 'commission';
  IF NOT FOUND THEN RETURN OLD; END IF;
  SELECT coalesce(sum(amount),0) INTO v_net FROM public.commission_entries WHERE sale_id = OLD.id;
  IF v_net <> 0 THEN
    INSERT INTO public.commission_entries(network_id, network_name, sale_id, entry_kind, sale_amount, rate, amount, currency)
    VALUES (c.network_id, c.network_name, OLD.id, 'reversal', -coalesce(OLD.price,0), c.rate, -v_net, c.currency)
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN OLD;
END $$;
CREATE TRIGGER trg_commission_on_sale_delete AFTER DELETE ON public.sales
  FOR EACH ROW EXECUTE FUNCTION public.commission_on_sale_delete();

-- mark refund deletes inside the existing reversal functions
DO $do$
DECLARE r record; v_def text; v_new text;
BEGIN
  FOR r IN SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'public' AND p.proname IN ('admin_reverse_sale','delete_sale')
             AND p.prosrc LIKE '%DELETE FROM public.sales WHERE id = _sale_id;%' LOOP
    v_def := pg_get_functiondef(r.oid);
    v_new := replace(v_def, 'DELETE FROM public.sales WHERE id = _sale_id;',
      'PERFORM set_config(''app.commission_refund'', ''on'', true); DELETE FROM public.sales WHERE id = _sale_id;');
    EXECUTE v_new;
  END LOOP;
  IF (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname='public' AND p.proname IN ('admin_reverse_sale','delete_sale')
        AND p.prosrc LIKE '%app.commission_refund%') < 2 THEN
    RAISE EXCEPTION 'COMMISSION_REFUND_PATCH_FAILED';
  END IF;
END $do$;

-- summary per network and currency
CREATE OR REPLACE FUNCTION public.commission_summary(_from timestamptz DEFAULT NULL, _to timestamptz DEFAULT NULL, _network_id uuid DEFAULT NULL)
RETURNS TABLE(network_id uuid, network_name text, currency text, rate numeric, is_exempt boolean, terms_accepted_at timestamptz,
              sales_count bigint, sales_total numeric, commission_total numeric, owner_share numeric, paid_total numeric,
              commission_all_time numeric, paid_all_time numeric, due_total numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_net uuid := _network_id;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF NOT public.is_superadmin(v_uid) THEN
    v_net := public.admin_network(v_uid);
    IF v_net IS NULL THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  END IF;
  RETURN QUERY
  WITH nets AS (
    SELECT n.id, n.name, n.currency FROM public.networks n WHERE v_net IS NULL OR n.id = v_net
  ), keys AS (
    SELECT n.id, n.currency AS cur FROM nets n
    UNION SELECT e.network_id, e.currency FROM public.commission_entries e WHERE e.network_id IN (SELECT id FROM nets)
    UNION SELECT s.network_id, s.currency FROM public.commission_settlements s WHERE s.network_id IN (SELECT id FROM nets)
  )
  SELECT k.id, n.name, k.cur, coalesce(cs.rate, 5), coalesce(cs.is_exempt, false), cs.terms_accepted_at,
    CASE WHEN k.cur = n.currency THEN (SELECT count(*) FROM public.sales sa WHERE sa.network_id = k.id
         AND (_from IS NULL OR sa.sold_at >= _from) AND (_to IS NULL OR sa.sold_at < _to)) ELSE 0 END,
    CASE WHEN k.cur = n.currency THEN (SELECT coalesce(sum(sa.price),0) FROM public.sales sa WHERE sa.network_id = k.id
         AND (_from IS NULL OR sa.sold_at >= _from) AND (_to IS NULL OR sa.sold_at < _to)) ELSE 0 END,
    (SELECT coalesce(sum(e.amount),0) FROM public.commission_entries e WHERE e.network_id = k.id AND e.currency = k.cur
         AND (_from IS NULL OR e.created_at >= _from) AND (_to IS NULL OR e.created_at < _to)),
    0::numeric,
    (SELECT coalesce(sum(s.amount),0) FROM public.commission_settlements s WHERE s.network_id = k.id AND s.currency = k.cur
         AND (_from IS NULL OR s.created_at >= _from) AND (_to IS NULL OR s.created_at < _to)),
    (SELECT coalesce(sum(e.amount),0) FROM public.commission_entries e WHERE e.network_id = k.id AND e.currency = k.cur),
    (SELECT coalesce(sum(s.amount),0) FROM public.commission_settlements s WHERE s.network_id = k.id AND s.currency = k.cur),
    0::numeric
  FROM keys k JOIN nets n ON n.id = k.id
  LEFT JOIN public.network_commission_settings cs ON cs.network_id = k.id;
END $$;

-- wrap to fill derived columns
ALTER FUNCTION public.commission_summary(timestamptz, timestamptz, uuid) RENAME TO _commission_summary_raw;
CREATE OR REPLACE FUNCTION public.commission_summary(_from timestamptz DEFAULT NULL, _to timestamptz DEFAULT NULL, _network_id uuid DEFAULT NULL)
RETURNS TABLE(network_id uuid, network_name text, currency text, rate numeric, is_exempt boolean, terms_accepted_at timestamptz,
              sales_count bigint, sales_total numeric, commission_total numeric, owner_share numeric, paid_total numeric,
              commission_all_time numeric, paid_all_time numeric, due_total numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.network_id, r.network_name, r.currency, r.rate, r.is_exempt, r.terms_accepted_at, r.sales_count, r.sales_total,
         r.commission_total, r.sales_total - r.commission_total, r.paid_total, r.commission_all_time, r.paid_all_time,
         round(r.commission_all_time - r.paid_all_time, 2)
  FROM public._commission_summary_raw(_from, _to, _network_id) r
  ORDER BY r.network_name, r.currency;
$$;

-- periodic report (day/week/month/year, Asia/Riyadh time)
CREATE OR REPLACE FUNCTION public.commission_period_report(_period text, _from timestamptz DEFAULT NULL, _to timestamptz DEFAULT NULL, _network_id uuid DEFAULT NULL)
RETURNS TABLE(bucket date, network_id uuid, network_name text, currency text, sales_count bigint, sales_total numeric, commission_total numeric, paid_total numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_net uuid := _network_id; v_p text := lower(coalesce(_period,'day'));
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF v_p NOT IN ('day','week','month','year') THEN RAISE EXCEPTION 'INVALID_PERIOD'; END IF;
  IF NOT public.is_superadmin(v_uid) THEN
    v_net := public.admin_network(v_uid);
    IF v_net IS NULL THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  END IF;
  RETURN QUERY
  WITH ev AS (
    SELECT date_trunc(v_p, sa.sold_at AT TIME ZONE 'Asia/Riyadh')::date b, sa.network_id nid, n.currency cur,
           1::bigint sc, sa.price st, 0::numeric ct, 0::numeric pt
      FROM public.sales sa JOIN public.networks n ON n.id = sa.network_id
     WHERE (v_net IS NULL OR sa.network_id = v_net) AND (_from IS NULL OR sa.sold_at >= _from) AND (_to IS NULL OR sa.sold_at < _to)
    UNION ALL
    SELECT date_trunc(v_p, e.created_at AT TIME ZONE 'Asia/Riyadh')::date, e.network_id, e.currency, 0, 0, e.amount, 0
      FROM public.commission_entries e
     WHERE (v_net IS NULL OR e.network_id = v_net) AND (_from IS NULL OR e.created_at >= _from) AND (_to IS NULL OR e.created_at < _to)
    UNION ALL
    SELECT date_trunc(v_p, s.created_at AT TIME ZONE 'Asia/Riyadh')::date, s.network_id, s.currency, 0, 0, 0, s.amount
      FROM public.commission_settlements s
     WHERE (v_net IS NULL OR s.network_id = v_net) AND (_from IS NULL OR s.created_at >= _from) AND (_to IS NULL OR s.created_at < _to)
  )
  SELECT ev.b, ev.nid, max(n.name), ev.cur, sum(ev.sc)::bigint, sum(ev.st), sum(ev.ct), sum(ev.pt)
    FROM ev LEFT JOIN public.networks n ON n.id = ev.nid
   GROUP BY ev.b, ev.nid, ev.cur
   ORDER BY ev.b DESC, 3;
END $$;

-- superadmin: rate and exemption
CREATE OR REPLACE FUNCTION public.superadmin_set_commission(_network_id uuid, _rate numeric, _exempt boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT public.is_superadmin(v_uid) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF _rate IS NULL OR _rate < 0 OR _rate > 100 THEN RAISE EXCEPTION 'INVALID_RATE'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.networks WHERE id = _network_id) THEN RAISE EXCEPTION 'NETWORK_NOT_FOUND'; END IF;
  INSERT INTO public.network_commission_settings(network_id, rate, is_exempt, updated_by, updated_at)
  VALUES (_network_id, round(_rate,2), coalesce(_exempt,false), v_uid, now())
  ON CONFLICT (network_id) DO UPDATE SET rate = EXCLUDED.rate, is_exempt = EXCLUDED.is_exempt, updated_by = v_uid, updated_at = now();
  INSERT INTO public.logs(user_id, action, entity, entity_id, metadata)
  VALUES (v_uid, 'SET_COMMISSION', 'network', _network_id, jsonb_build_object('rate', round(_rate,2), 'exempt', coalesce(_exempt,false)));
END $$;

-- superadmin: record a settlement (cannot exceed what is due in that currency)
CREATE OR REPLACE FUNCTION public.superadmin_record_commission_payment(_network_id uuid, _currency text, _amount numeric, _note text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_due numeric; v_id uuid;
BEGIN
  IF v_uid IS NULL OR NOT public.is_superadmin(v_uid) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF _amount IS NULL OR _amount <= 0 THEN RAISE EXCEPTION 'INVALID_AMOUNT'; END IF;
  PERFORM 1 FROM public.network_commission_settings WHERE network_id = _network_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NETWORK_NOT_FOUND'; END IF;
  SELECT coalesce((SELECT sum(amount) FROM public.commission_entries WHERE network_id = _network_id AND currency = _currency),0)
       - coalesce((SELECT sum(amount) FROM public.commission_settlements WHERE network_id = _network_id AND currency = _currency),0)
    INTO v_due;
  IF round(_amount,2) > round(v_due,2) THEN RAISE EXCEPTION 'AMOUNT_EXCEEDS_DUE'; END IF;
  INSERT INTO public.commission_settlements(network_id, currency, amount, note, recorded_by)
  VALUES (_network_id, _currency, round(_amount,2), NULLIF(left(trim(coalesce(_note,'')),300),''), v_uid) RETURNING id INTO v_id;
  INSERT INTO public.logs(user_id, action, entity, entity_id, metadata)
  VALUES (v_uid, 'COMMISSION_PAYMENT', 'network', _network_id, jsonb_build_object('amount', round(_amount,2), 'currency', _currency, 'settlement_id', v_id));
  RETURN v_id;
END $$;

-- owner accepts the terms shown to them
CREATE OR REPLACE FUNCTION public.accept_commission_terms()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_net uuid := public.admin_network(auth.uid());
BEGIN
  IF v_net IS NULL THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  UPDATE public.network_commission_settings SET terms_accepted_at = now(), terms_rate = CASE WHEN is_exempt THEN 0 ELSE rate END
   WHERE network_id = v_net AND terms_accepted_at IS NULL;
END $$;

-- superadmin: device targets of a network's owner/admins for commission notices
CREATE OR REPLACE FUNCTION public.commission_push_targets(_network_id uuid)
RETURNS TABLE(user_id uuid, token text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, dt.token FROM public.profiles p
  JOIN public.user_roles ur ON ur.user_id = p.id AND ur.role = 'admin'
  LEFT JOIN public.device_tokens dt ON dt.user_id = p.id
  WHERE public.is_superadmin(auth.uid())
    AND (p.network_id = _network_id OR EXISTS (SELECT 1 FROM public.networks n WHERE n.id = _network_id AND n.owner_id = p.id));
$$;

REVOKE EXECUTE ON FUNCTION public._commission_summary_raw(timestamptz, timestamptz, uuid) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.commission_summary(timestamptz, timestamptz, uuid), public.commission_period_report(text, timestamptz, timestamptz, uuid),
  public.superadmin_set_commission(uuid, numeric, boolean), public.superadmin_record_commission_payment(uuid, text, numeric, text),
  public.accept_commission_terms(), public.commission_push_targets(uuid),
  public.commission_on_sale_insert(), public.commission_on_sale_update(), public.commission_on_sale_delete(), public.commission_settings_for_new_network()
  FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.commission_on_sale_insert(), public.commission_on_sale_update(), public.commission_on_sale_delete(), public.commission_settings_for_new_network() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.commission_summary(timestamptz, timestamptz, uuid), public.commission_period_report(text, timestamptz, timestamptz, uuid),
  public.superadmin_set_commission(uuid, numeric, boolean), public.superadmin_record_commission_payment(uuid, text, numeric, text),
  public.accept_commission_terms(), public.commission_push_targets(uuid) TO authenticated, service_role;
