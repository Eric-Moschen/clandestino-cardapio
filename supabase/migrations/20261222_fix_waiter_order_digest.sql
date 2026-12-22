-- Corrige a resolução de digest() na função SECURITY DEFINER.
-- No Supabase, pgcrypto normalmente é instalado no schema extensions.
-- As tabelas e funções da aplicação continuam referenciadas com schema explícito.
alter function public.create_waiter_order(uuid,uuid,text,text,jsonb)
  set search_path = extensions, pg_catalog;
