-- Pedidos, adicionais exclusivos do garçom, SLA e auditoria.
-- Aplicar uma única vez após supabase/schema.sql.
begin;

alter table public.products
  add column if not exists prep_time_minutes integer not null default 15
    check (prep_time_minutes between 1 and 240),
  add column if not exists has_waiter_addons boolean not null default false;

-- Evita expor campos operacionais pelo endpoint REST público de products.
-- Anon recebe apenas colunas do cardápio; authenticated (equipe/admin) pode ler os campos operacionais.
revoke select on public.products from anon, authenticated;
grant select (id,category_id,name,description,ingredients,details,price,image_path,video_path,is_available,sort_order,created_at,updated_at)
  on public.products to anon;
grant select on public.products to authenticated;

-- Usuários autenticados sem vínculo de equipe também não recebem campos operacionais.
drop policy if exists "Public reads available products" on public.products;
create policy "Public reads available products" on public.products for select to anon, authenticated using (
  (is_available = true and exists (select 1 from public.categories c where c.id = category_id and c.is_active = true)
    and (auth.role() = 'anon' or (select public.is_active_staff()) or (select public.is_admin())))
  or (select public.is_admin())
);

alter table public.staff_users
  add column if not exists role text not null default 'WAITER'
    check (role in ('WAITER','KITCHEN','MANAGER'));

create table if not exists public.waiter_product_addons (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  price numeric(10,2) not null default 0 check (price >= 0),
  is_active boolean not null default true,
  min_quantity integer not null default 0 check (min_quantity between 0 and 20),
  max_quantity integer not null default 1 check (max_quantity between 1 and 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint waiter_addon_quantity_check check (min_quantity <= max_quantity)
);
create index if not exists waiter_addons_product_idx on public.waiter_product_addons(product_id,is_active);

create table if not exists public.restaurant_settings (
  id boolean primary key default true check (id),
  print_timeout_minutes integer not null default 5 check (print_timeout_minutes between 1 and 120),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
insert into public.restaurant_settings(id) values(true) on conflict(id) do nothing;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.restaurant_tables(id) on delete restrict,
  waiter_id uuid not null references public.staff_users(user_id) on delete restrict,
  draft_session_id uuid not null,
  idempotency_key text not null check(length(idempotency_key) between 16 and 128),
  request_hash text not null,
  status text not null default 'CREATED'
    check(status in ('CREATED','PRINTED','IN_PREPARATION','FINISHED')),
  notes text not null default '',
  subtotal numeric(12,2) not null check(subtotal >= 0),
  created_at timestamptz not null default now(),
  printed_at timestamptz,
  printed_by uuid references auth.users(id),
  printed_by_name text,
  print_count integer not null default 0 check(print_count >= 0),
  preparation_started_at timestamptz,
  finished_at timestamptz,
  unique(waiter_id,idempotency_key)
);
create index if not exists orders_status_created_idx on public.orders(status,created_at);
create index if not exists orders_table_created_idx on public.orders(table_id,created_at desc);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  unit_price numeric(10,2) not null check(unit_price >= 0),
  prep_time_minutes integer not null check(prep_time_minutes between 1 and 240),
  quantity integer not null check(quantity between 1 and 99),
  notes text not null default '',
  line_total numeric(12,2) not null check(line_total >= 0)
);
create index if not exists order_items_order_idx on public.order_items(order_id);

create table if not exists public.order_item_addons (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items(id) on delete cascade,
  addon_id uuid references public.waiter_product_addons(id) on delete set null,
  addon_name text not null,
  unit_price numeric(10,2) not null check(unit_price >= 0),
  quantity integer not null check(quantity between 1 and 20),
  line_total numeric(12,2) not null check(line_total >= 0)
);
create index if not exists order_item_addons_item_idx on public.order_item_addons(order_item_id);

create table if not exists public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  event_type text not null check(event_type in ('CREATED','PRINT_REQUESTED','PRINTED','IN_PREPARATION','FINISHED','REPRINTED')),
  actor_id uuid references auth.users(id),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists order_events_order_idx on public.order_events(order_id,created_at);

alter table public.waiter_product_addons enable row level security;
alter table public.restaurant_settings enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_item_addons enable row level security;
alter table public.order_events enable row level security;

drop policy if exists "Admins manage waiter addons" on public.waiter_product_addons;
create policy "Admins manage waiter addons" on public.waiter_product_addons
 for all to authenticated using((select public.is_admin())) with check((select public.is_admin()));
drop policy if exists "Staff read active waiter addons" on public.waiter_product_addons;
create policy "Staff read active waiter addons" on public.waiter_product_addons
 for select to authenticated using(is_active and exists(select 1 from public.staff_users s where s.user_id=(select auth.uid()) and s.is_active and s.role in ('WAITER','MANAGER')));

drop policy if exists "Admins manage restaurant settings" on public.restaurant_settings;
create policy "Admins manage restaurant settings" on public.restaurant_settings
 for all to authenticated using((select public.is_admin())) with check((select public.is_admin()));
drop policy if exists "Staff read restaurant settings" on public.restaurant_settings;
create policy "Staff read restaurant settings" on public.restaurant_settings
 for select to authenticated using((select public.is_active_staff()));

drop policy if exists "Staff read orders" on public.orders;
create policy "Staff read orders" on public.orders for select to authenticated
 using((select public.is_active_staff()) or (select public.is_admin()));
drop policy if exists "Staff read order items" on public.order_items;
create policy "Staff read order items" on public.order_items for select to authenticated
 using(exists(select 1 from public.orders o where o.id=order_id and ((select public.is_active_staff()) or (select public.is_admin()))));
drop policy if exists "Staff read order item addons" on public.order_item_addons;
create policy "Staff read order item addons" on public.order_item_addons for select to authenticated
 using(exists(select 1 from public.order_items i join public.orders o on o.id=i.order_id where i.id=order_item_id and ((select public.is_active_staff()) or (select public.is_admin()))));
drop policy if exists "Staff read order events" on public.order_events;
create policy "Staff read order events" on public.order_events for select to authenticated
 using(exists(select 1 from public.orders o where o.id=order_id and ((select public.is_active_staff()) or (select public.is_admin()))));

grant select on public.waiter_product_addons,public.restaurant_settings,public.orders,public.order_items,public.order_item_addons,public.order_events to authenticated;
grant insert,update,delete on public.waiter_product_addons,public.restaurant_settings to authenticated;
grant select on public.products to authenticated;

-- Criação autoritativa: preço, disponibilidade, adicionais e tempo são lidos do banco.
create or replace function public.create_waiter_order(
 p_table_id uuid,p_draft_session_id uuid,p_idempotency_key text,p_notes text,p_items jsonb
) returns uuid
language plpgsql security definer set search_path=''
as $$
declare
 v_uid uuid := (select auth.uid());
 v_order_id uuid;
 v_table_number integer;
 v_item jsonb;
 v_product public.products%rowtype;
 v_order_item_id uuid;
 v_qty integer;
 v_addon jsonb;
 v_addon_row public.waiter_product_addons%rowtype;
 v_addon_qty integer;
 v_item_total numeric(12,2);
 v_subtotal numeric(12,2):=0;
 v_hash text;
 v_existing public.orders%rowtype;
begin
 if v_uid is null or not exists(select 1 from public.staff_users s where s.user_id=v_uid and s.is_active and s.role in ('WAITER','MANAGER')) then
   raise exception 'FORBIDDEN' using errcode='42501';
 end if;
 if p_table_id is null or p_draft_session_id is null or p_idempotency_key is null or length(p_idempotency_key) not between 16 and 128
   or p_items is null or jsonb_typeof(p_items) is distinct from 'array' then
   raise exception 'INVALID_ORDER' using errcode='22023';
 end if;
 if jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>50 then
   raise exception 'INVALID_ORDER' using errcode='22023';
 end if;
 select number into v_table_number from public.restaurant_tables where id=p_table_id and is_active for update;
 if v_table_number is null then raise exception 'TABLE_UNAVAILABLE' using errcode='22023'; end if;
 v_hash:=encode(digest(jsonb_build_object('table',p_table_id,'draft',p_draft_session_id,'notes',left(coalesce(p_notes,''),1000),'items',p_items)::text,'sha256'),'hex');
 select * into v_existing from public.orders where waiter_id=v_uid and idempotency_key=p_idempotency_key;
 if found then
   if v_existing.request_hash<>v_hash then raise exception 'IDEMPOTENCY_CONFLICT' using errcode='23505'; end if;
   return v_existing.id;
 end if;
 insert into public.orders(table_id,waiter_id,draft_session_id,idempotency_key,request_hash,notes,subtotal)
 values(p_table_id,v_uid,p_draft_session_id,p_idempotency_key,v_hash,left(coalesce(p_notes,''),1000),0)
 returning id into v_order_id;

 for v_item in select value from jsonb_array_elements(p_items) loop
   select * into v_product from public.products where id=(v_item->>'productId')::uuid and is_available for share;
   if not found then raise exception 'PRODUCT_UNAVAILABLE' using errcode='22023'; end if;
   v_qty:=coalesce((v_item->>'quantity')::integer,0);
   if v_qty not between 1 and 99 then raise exception 'INVALID_QUANTITY' using errcode='22023'; end if;
   v_item_total:=v_product.price*v_qty;
   insert into public.order_items(order_id,product_id,product_name,unit_price,prep_time_minutes,quantity,notes,line_total)
   values(v_order_id,v_product.id,v_product.name,v_product.price,v_product.prep_time_minutes,v_qty,left(coalesce(v_item->>'notes',''),500),v_item_total)
   returning id into v_order_item_id;
   if jsonb_typeof(coalesce(v_item->'addons','[]'::jsonb))<>'array' then raise exception 'INVALID_ADDONS' using errcode='22023'; end if;
   if not v_product.has_waiter_addons and jsonb_array_length(coalesce(v_item->'addons','[]'::jsonb))>0 then
     raise exception 'ADDONS_NOT_ALLOWED' using errcode='22023';
   end if;
   for v_addon in select value from jsonb_array_elements(coalesce(v_item->'addons','[]'::jsonb)) loop
     select * into v_addon_row from public.waiter_product_addons
       where id=(v_addon->>'addonId')::uuid and product_id=v_product.id and is_active for share;
     if not found then raise exception 'INVALID_ADDON' using errcode='22023'; end if;
     v_addon_qty:=coalesce((v_addon->>'quantity')::integer,0);
     if v_addon_qty not between v_addon_row.min_quantity and v_addon_row.max_quantity then raise exception 'INVALID_ADDON_QUANTITY' using errcode='22023'; end if;
     insert into public.order_item_addons(order_item_id,addon_id,addon_name,unit_price,quantity,line_total)
     values(v_order_item_id,v_addon_row.id,v_addon_row.name,v_addon_row.price,v_addon_qty,v_addon_row.price*v_addon_qty);
     v_item_total:=v_item_total+(v_addon_row.price*v_addon_qty);
   end loop;
   if exists (
     select 1 from public.waiter_product_addons a
     where a.product_id=v_product.id and a.is_active and a.min_quantity>0
       and not exists(select 1 from public.order_item_addons ia where ia.order_item_id=v_order_item_id and ia.addon_id=a.id and ia.quantity>=a.min_quantity)
   ) then raise exception 'REQUIRED_ADDON_MISSING' using errcode='22023'; end if;
   update public.order_items set line_total=v_item_total where id=v_order_item_id;
   v_subtotal:=v_subtotal+v_item_total;
 end loop;
 update public.orders set subtotal=v_subtotal where id=v_order_id;
 insert into public.order_events(order_id,event_type,actor_id) values(v_order_id,'CREATED',v_uid);
 return v_order_id;
exception when unique_violation then
 select * into v_existing from public.orders where waiter_id=v_uid and idempotency_key=p_idempotency_key;
 if found and v_existing.request_hash=v_hash then return v_existing.id; end if;
 raise;
end $$;
revoke all on function public.create_waiter_order(uuid,uuid,text,text,jsonb) from public;
grant execute on function public.create_waiter_order(uuid,uuid,text,text,jsonb) to authenticated;

create or replace function public.record_order_print(p_order_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare v_uid uuid := (select auth.uid()); v_status text;
begin
 if v_uid is null or not exists(select 1 from public.staff_users where user_id=v_uid and is_active) and not (select public.is_admin()) then
   raise exception 'FORBIDDEN' using errcode='42501';
 end if;
 select status into v_status from public.orders where id=p_order_id for update;
 if v_status is null then raise exception 'ORDER_NOT_FOUND' using errcode='P0002'; end if;
 update public.orders set
   printed_at=coalesce(printed_at,now()), printed_by=coalesce(printed_by,v_uid),
   printed_by_name=coalesce(printed_by_name,(select display_name from public.staff_users where user_id=v_uid),'Administrador'),
   print_count=print_count+1,
   status=case when status='CREATED' then 'PRINTED' else status end
 where id=p_order_id;
 insert into public.order_events(order_id,event_type,actor_id,details)
 values(p_order_id,case when v_status='CREATED' then 'PRINTED' else 'REPRINTED' end,v_uid,jsonb_build_object('previousStatus',v_status));
end $$;
revoke all on function public.record_order_print(uuid) from public;
grant execute on function public.record_order_print(uuid) to authenticated;

create or replace function public.transition_waiter_order(p_order_id uuid,p_next_status text)
returns void language plpgsql security definer set search_path=''
as $$
declare v_uid uuid := (select auth.uid()); v_current text;
begin
 if v_uid is null or (not exists(select 1 from public.staff_users where user_id=v_uid and is_active and role in ('KITCHEN','MANAGER')) and not (select public.is_admin())) then
   raise exception 'FORBIDDEN' using errcode='42501';
 end if;
 select status into v_current from public.orders where id=p_order_id for update;
 if v_current is null then raise exception 'ORDER_NOT_FOUND' using errcode='P0002'; end if;
 if not ((v_current='PRINTED' and p_next_status='IN_PREPARATION') or (v_current='IN_PREPARATION' and p_next_status='FINISHED')) then
   raise exception 'INVALID_TRANSITION' using errcode='22023';
 end if;
 update public.orders set status=p_next_status,
   preparation_started_at=case when p_next_status='IN_PREPARATION' then now() else preparation_started_at end,
   finished_at=case when p_next_status='FINISHED' then now() else finished_at end
 where id=p_order_id;
 insert into public.order_events(order_id,event_type,actor_id) values(p_order_id,p_next_status,v_uid);
end $$;
revoke all on function public.transition_waiter_order(uuid,text) from public;
grant execute on function public.transition_waiter_order(uuid,text) to authenticated;

-- Publicação em tempo real das tabelas operacionais. Idempotente.
do $$ begin
 alter publication supabase_realtime add table public.products;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
 alter publication supabase_realtime add table public.waiter_product_addons;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
 alter publication supabase_realtime add table public.orders;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
 alter publication supabase_realtime add table public.order_items;
exception when duplicate_object then null; when undefined_object then null; end $$;

commit;
