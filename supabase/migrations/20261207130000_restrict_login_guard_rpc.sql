-- The existing server login and the dedicated edge login both use service_role.
-- Prevent unauthenticated callers from clearing lockouts or reading guard state.
REVOKE EXECUTE ON FUNCTION public.login_guard_check(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.login_guard_record(text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.login_guard_check(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.login_guard_record(text, boolean) TO service_role;
