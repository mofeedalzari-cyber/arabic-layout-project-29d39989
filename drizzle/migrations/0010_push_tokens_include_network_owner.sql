CREATE OR REPLACE FUNCTION public.network_admin_push_tokens(_network_id uuid)
RETURNS TABLE(token text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT dt.token
  FROM public.device_tokens dt
  JOIN public.user_roles ur ON ur.user_id = dt.user_id AND ur.role = 'admin'
  JOIN public.profiles p ON p.id = dt.user_id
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

CREATE OR REPLACE FUNCTION public.agent_push_tokens(_agent_id uuid)
RETURNS TABLE(token text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT dt.token
  FROM public.device_tokens dt
  JOIN public.profiles p ON p.id = dt.user_id
  WHERE dt.user_id = _agent_id
    AND EXISTS (
      SELECT 1 FROM public.profiles me
      JOIN public.user_roles ur ON ur.user_id = me.id AND ur.role IN ('admin','superadmin')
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

REVOKE ALL ON FUNCTION public.network_admin_push_tokens(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.network_admin_push_tokens(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.agent_push_tokens(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.agent_push_tokens(uuid) TO authenticated, service_role;