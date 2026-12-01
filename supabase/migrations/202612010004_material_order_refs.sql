-- Ordens com baixa de materiais (01/12/2026): lista unica das ordens (BDESK/OS) com lancamento real, para marcar nos
-- chamados "com materiais" / "sem materiais" e filtrar os Finalizados. Um array so (o PostgREST corta setof em 1000).
CREATE OR REPLACE FUNCTION public.material_order_refs()
RETURNS text[]
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT coalesce(array_agg(DISTINCT order_ref), '{}') FROM public.material_usage WHERE NOT is_test AND order_ref <> '';
$$;
REVOKE ALL ON FUNCTION public.material_order_refs() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.material_order_refs() TO service_role;
