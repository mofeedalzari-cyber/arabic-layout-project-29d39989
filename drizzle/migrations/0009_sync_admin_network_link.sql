-- 1. Backfill profiles.network_id for admins who own a network but have NULL network_id
UPDATE public.profiles p
SET network_id = n.id
FROM (
  SELECT DISTINCT ON (owner_id) owner_id, id
  FROM public.networks
  WHERE owner_id IS NOT NULL
  ORDER BY owner_id, created_at ASC
) n
WHERE p.id = n.owner_id
  AND p.network_id IS NULL;

-- 2. Keep profiles.network_id synced when a network is created or assigned an owner
CREATE OR REPLACE FUNCTION public.sync_owner_profile_network()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.owner_id IS NOT NULL THEN
    UPDATE public.profiles
    SET network_id = NEW.id
    WHERE id = NEW.owner_id
      AND network_id IS NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_networks_sync_owner_profile ON public.networks;
CREATE TRIGGER trg_networks_sync_owner_profile
  AFTER INSERT OR UPDATE OF owner_id ON public.networks
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_owner_profile_network();

-- 3. Update announcements RLS policies to also authorize network owners
DROP POLICY IF EXISTS announcements_insert_admin ON public.announcements;
CREATE POLICY announcements_insert_admin
ON public.announcements
FOR INSERT
TO authenticated
WITH CHECK (
  sender_id = auth.uid()
  AND (
    (
      public.has_role(auth.uid(), 'admin'::public.app_role)
      AND (
        EXISTS (
          SELECT 1 FROM public.profiles me
          WHERE me.id = auth.uid() AND me.network_id = announcements.network_id
        )
        OR EXISTS (
          SELECT 1 FROM public.networks n
          WHERE n.id = announcements.network_id AND n.owner_id = auth.uid()
        )
      )
    )
    OR public.is_superadmin(auth.uid())
  )
);

DROP POLICY IF EXISTS announcements_select_same_network ON public.announcements;
CREATE POLICY announcements_select_same_network
ON public.announcements
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles me
    WHERE me.id = auth.uid() AND me.network_id = announcements.network_id
  )
  OR EXISTS (
    SELECT 1 FROM public.networks n
    WHERE n.id = announcements.network_id AND n.owner_id = auth.uid()
  )
  OR public.is_superadmin(auth.uid())
);

DROP POLICY IF EXISTS announcements_delete_admin ON public.announcements;
CREATE POLICY announcements_delete_admin
ON public.announcements
FOR DELETE
TO authenticated
USING (
  (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    AND (
      EXISTS (
        SELECT 1 FROM public.profiles me
        WHERE me.id = auth.uid() AND me.network_id = announcements.network_id
      )
      OR EXISTS (
        SELECT 1 FROM public.networks n
        WHERE n.id = announcements.network_id AND n.owner_id = auth.uid()
      )
    )
  )
  OR public.is_superadmin(auth.uid())
);

-- 4. Update network_agent_push_tokens to also authorize network owners
CREATE OR REPLACE FUNCTION public.network_agent_push_tokens(_network_id uuid)
RETURNS TABLE(token text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT dt.token
  FROM public.device_tokens dt
  JOIN public.profiles p ON p.id = dt.user_id
  JOIN public.user_roles ur ON ur.user_id = dt.user_id AND ur.role = 'agent'
  WHERE p.network_id = _network_id
    AND p.is_active
    AND EXISTS (
      SELECT 1 FROM public.profiles me
      JOIN public.user_roles mur ON mur.user_id = me.id AND mur.role IN ('admin','superadmin')
      WHERE me.id = auth.uid()
        AND (
          mur.role = 'superadmin'
          OR me.network_id = _network_id
          OR EXISTS (
            SELECT 1 FROM public.networks n
            WHERE n.id = _network_id AND n.owner_id = auth.uid()
          )
        )
    );
$function$;

REVOKE ALL ON FUNCTION public.network_agent_push_tokens(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.network_agent_push_tokens(uuid) TO authenticated, service_role;