CREATE TABLE IF NOT EXISTS public.user_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  network_id uuid REFERENCES public.networks(id) ON DELETE CASCADE,
  kind text NOT NULL,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  path text NOT NULL DEFAULT '/app',
  tag text,
  dedupe_key text,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, UPDATE, DELETE ON public.user_notifications TO authenticated;
GRANT ALL ON public.user_notifications TO service_role;

ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can select own notifications" ON public.user_notifications;
CREATE POLICY "Users can select own notifications"
  ON public.user_notifications
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Users can update own notifications" ON public.user_notifications;
CREATE POLICY "Users can update own notifications"
  ON public.user_notifications
  FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Users can delete own notifications" ON public.user_notifications;
CREATE POLICY "Users can delete own notifications"
  ON public.user_notifications
  FOR DELETE
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE UNIQUE INDEX IF NOT EXISTS user_notifications_user_dedupe_uidx
  ON public.user_notifications (user_id, dedupe_key)
  WHERE dedupe_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS user_notifications_user_unread_idx
  ON public.user_notifications (user_id, is_read, created_at DESC);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'user_notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_notifications;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.network_admin_push_targets(_network_id uuid)
RETURNS TABLE(user_id uuid, token text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT p.id AS user_id, dt.token
  FROM public.profiles p
  JOIN public.user_roles ur ON ur.user_id = p.id AND ur.role = 'admin'
  LEFT JOIN public.device_tokens dt ON dt.user_id = p.id
  WHERE p.is_active
    AND (
      p.network_id = _network_id
      OR EXISTS (
        SELECT 1 FROM public.networks n
        WHERE n.id = _network_id AND n.owner_id = p.id
      )
    )
    AND EXISTS (
      SELECT 1 FROM public.profiles me
      WHERE me.id = auth.uid()
        AND (
          me.network_id = _network_id
          OR EXISTS (
            SELECT 1 FROM public.networks n
            WHERE n.id = _network_id AND n.owner_id = auth.uid()
          )
        )
    );
$function$;

CREATE OR REPLACE FUNCTION public.agent_push_targets(_agent_id uuid)
RETURNS TABLE(user_id uuid, token text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT p.id AS user_id, dt.token
  FROM public.profiles p
  LEFT JOIN public.device_tokens dt ON dt.user_id = p.id
  WHERE p.id = _agent_id
    AND EXISTS (
      SELECT 1 FROM public.profiles me
      JOIN public.user_roles ur ON ur.user_id = me.id AND ur.role IN ('admin', 'superadmin')
      WHERE me.id = auth.uid()
        AND (
          ur.role = 'superadmin'
          OR me.network_id = p.network_id
          OR EXISTS (
            SELECT 1 FROM public.networks n
            WHERE n.id = p.network_id AND n.owner_id = auth.uid()
          )
        )
    );
$function$;

CREATE OR REPLACE FUNCTION public.network_agent_push_targets(_network_id uuid)
RETURNS TABLE(user_id uuid, token text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT p.id AS user_id, dt.token
  FROM public.profiles p
  JOIN public.user_roles ur ON ur.user_id = p.id AND ur.role = 'agent'
  LEFT JOIN public.device_tokens dt ON dt.user_id = p.id
  WHERE p.network_id = _network_id
    AND p.is_active
    AND EXISTS (
      SELECT 1 FROM public.profiles me
      JOIN public.user_roles myr ON myr.user_id = me.id AND myr.role IN ('admin', 'superadmin')
      WHERE me.id = auth.uid()
        AND (
          myr.role = 'superadmin'
          OR me.network_id = _network_id
          OR EXISTS (
            SELECT 1 FROM public.networks n
            WHERE n.id = _network_id AND n.owner_id = auth.uid()
          )
        )
    );
$function$;

CREATE OR REPLACE FUNCTION public.mark_notifications_read(
  _ids uuid[] DEFAULT NULL,
  _path text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_remaining integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN 0;
  END IF;

  IF _ids IS NOT NULL AND array_length(_ids, 1) > 0 THEN
    UPDATE public.user_notifications
    SET is_read = true, read_at = now()
    WHERE user_id = v_uid
      AND is_read = false
      AND id = ANY(_ids);
  ELSIF _path IS NOT NULL AND length(trim(_path)) > 0 THEN
    UPDATE public.user_notifications
    SET is_read = true, read_at = now()
    WHERE user_id = v_uid
      AND is_read = false
      AND (path = _path OR path LIKE _path || '?%');
  ELSE
    UPDATE public.user_notifications
    SET is_read = true, read_at = now()
    WHERE user_id = v_uid
      AND is_read = false;
  END IF;

  SELECT count(*)::integer INTO v_remaining
  FROM public.user_notifications
  WHERE user_id = v_uid
    AND is_read = false;

  RETURN COALESCE(v_remaining, 0);
END;
$function$;

REVOKE ALL ON FUNCTION public.network_admin_push_targets(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.network_admin_push_targets(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.agent_push_targets(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.agent_push_targets(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.network_agent_push_targets(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.network_agent_push_targets(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.mark_notifications_read(uuid[], text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.mark_notifications_read(uuid[], text) TO authenticated;