create or replace function public.replace_waiter_product_addons(p_product_id uuid,p_enabled boolean,p_addons jsonb)
returns void language plpgsql security definer set search_path=''
as $$ declare v_addon jsonb; begin
 if not (select public.is_admin()) then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if jsonb_typeof(p_addons)<>'array' or jsonb_array_length(p_addons)>30 then raise exception 'INVALID_ADDONS' using errcode='22023'; end if;
 if p_enabled and jsonb_array_length(p_addons)=0 then raise exception 'ADDON_REQUIRED' using errcode='22023'; end if;
 if not exists(select 1 from public.products where id=p_product_id) then raise exception 'PRODUCT_NOT_FOUND'; end if;
 delete from public.waiter_product_addons where product_id=p_product_id;
 update public.products set has_waiter_addons=p_enabled where id=p_product_id;
 if p_enabled then for v_addon in select value from jsonb_array_elements(p_addons) loop
  if length(trim(coalesce(v_addon->>'name','')))<1 or length(trim(v_addon->>'name'))>80 or coalesce((v_addon->>'price')::numeric,-1)<0 or coalesce((v_addon->>'min_quantity')::integer,0)<0 or coalesce((v_addon->>'min_quantity')::integer,0)>20 or coalesce((v_addon->>'max_quantity')::integer,1)<1 or coalesce((v_addon->>'max_quantity')::integer,1)>20 or coalesce((v_addon->>'min_quantity')::integer,0)>coalesce((v_addon->>'max_quantity')::integer,1) then raise exception 'INVALID_ADDON' using errcode='22023'; end if;
  insert into public.waiter_product_addons(product_id,name,price,is_active,min_quantity,max_quantity) values(p_product_id,trim(v_addon->>'name'),(v_addon->>'price')::numeric,coalesce((v_addon->>'is_active')::boolean,true),coalesce((v_addon->>'min_quantity')::integer,0),coalesce((v_addon->>'max_quantity')::integer,1));
 end loop; end if;
end $$;
revoke all on function public.replace_waiter_product_addons(uuid,boolean,jsonb) from public;
grant execute on function public.replace_waiter_product_addons(uuid,boolean,jsonb) to authenticated;
