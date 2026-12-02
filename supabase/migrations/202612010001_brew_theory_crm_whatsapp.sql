-- BREW THEORY CRM + returning-customer WhatsApp
-- Apply AFTER the existing admin.sql setup. Safe to re-run.
create extension if not exists pgcrypto;

alter table public.orders
  add column if not exists customer_id uuid,
  add column if not exists whatsapp_opt_in boolean not null default false,
  add column if not exists returning_customer boolean not null default false;

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 2 and 60),
  phone_normalized text not null unique check (phone_normalized ~ '^[6-9][0-9]{9}$'),
  whatsapp_opt_in boolean not null default false,
  consent_at timestamptz,
  first_visit timestamptz not null default now(),
  last_visit timestamptz not null default now(),
  total_visits integer not null default 0 check (total_visits >= 0),
  total_orders integer not null default 0 check (total_orders >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.orders drop constraint if exists orders_customer_id_fkey;
alter table public.orders add constraint orders_customer_id_fkey
  foreign key (customer_id) references public.customers(id) on delete set null;
create index if not exists customers_last_visit_idx on public.customers(last_visit desc);
create index if not exists customers_repeat_idx on public.customers(total_visits desc) where total_visits > 1;
create index if not exists orders_customer_id_idx on public.orders(customer_id);

create table if not exists public.customer_visits (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  order_id uuid not null unique references public.orders(id) on delete cascade,
  visited_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists customer_visits_customer_time_idx on public.customer_visits(customer_id, visited_at desc);

create table if not exists public.customer_gallery (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 2 and 60),
  caption text check (caption is null or length(caption)<=160),
  object_path text not null unique,
  status text not null default 'pending' check (status in ('pending','approved','hidden')),
  created_at timestamptz not null default now()
);
create index if not exists customer_gallery_status_time_idx on public.customer_gallery(status,created_at desc);

create table if not exists public.whatsapp_settings (
  id integer primary key default 1 check (id=1),
  enabled boolean not null default false,
  cooldown_hours integer not null default 24 check (cooldown_hours between 1 and 720),
  template_name text not null default 'brew_theory_returning_customer',
  language_code text not null default 'bn',
  updated_at timestamptz not null default now()
);
insert into public.whatsapp_settings(id) values(1) on conflict (id) do nothing;

create table if not exists public.whatsapp_message_queue (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  order_id uuid not null unique references public.orders(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','processing','sent','failed','skipped')),
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists whatsapp_queue_due_idx on public.whatsapp_message_queue(status,next_attempt_at);

create table if not exists public.whatsapp_message_log (
  id uuid primary key default gen_random_uuid(),
  queue_id uuid unique references public.whatsapp_message_queue(id) on delete set null,
  customer_id uuid not null references public.customers(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  phone_normalized text not null,
  status text not null check (status in ('queued','sent','delivered','read','failed','skipped')),
  template_name text,
  whatsapp_message_id text unique,
  error_message text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists whatsapp_log_customer_time_idx on public.whatsapp_message_log(customer_id,created_at desc);
create index if not exists whatsapp_log_status_idx on public.whatsapp_message_log(status,created_at desc);

create or replace function public.bt_log_queued_whatsapp()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_phone text;
begin
  select phone_normalized into v_phone from public.customers where id=new.customer_id;
  insert into public.whatsapp_message_log(queue_id,customer_id,order_id,phone_normalized,status)
  values(new.id,new.customer_id,new.order_id,coalesce(v_phone,''),'queued')
  on conflict(queue_id) do nothing;
  return new;
end $$;
drop trigger if exists bt_whatsapp_queue_log on public.whatsapp_message_queue;
create trigger bt_whatsapp_queue_log after insert on public.whatsapp_message_queue
for each row execute function public.bt_log_queued_whatsapp();

create or replace function public.bt_normalize_phone(p_phone text)
returns text language sql immutable set search_path=public as $$
  select right(regexp_replace(coalesce(p_phone,''),'[^0-9]','','g'),10)
$$;

create or replace function public.bt_after_order_customer()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_customer_id uuid; v_existing_visits integer := 0; v_phone text; v_opt_in boolean;
begin
  v_phone := public.bt_normalize_phone(new.customer_phone);
  select id,total_visits into v_customer_id,v_existing_visits
    from public.customers where phone_normalized=v_phone for update;

  if v_customer_id is null then
    insert into public.customers(name,phone_normalized,whatsapp_opt_in,consent_at,first_visit,last_visit,total_visits,total_orders)
    values(new.customer_name,v_phone,new.whatsapp_opt_in,case when new.whatsapp_opt_in then now() else null end,new.created_at,new.created_at,1,1)
    on conflict(phone_normalized) do update set
      name=excluded.name,
      whatsapp_opt_in=public.customers.whatsapp_opt_in or excluded.whatsapp_opt_in,
      consent_at=case when excluded.whatsapp_opt_in then now() else public.customers.consent_at end,
      last_visit=excluded.last_visit,
      total_visits=public.customers.total_visits+1,
      total_orders=public.customers.total_orders+1,
      updated_at=now()
    returning id into v_customer_id;
    -- If this order raced with another first order, the unique conflict means
    -- the customer was already known; queue eligibility is still guarded below.
    select total_visits,whatsapp_opt_in into v_existing_visits,v_opt_in
      from public.customers where id=v_customer_id;
    v_existing_visits := greatest(coalesce(v_existing_visits,1)-1,0);
    new.whatsapp_opt_in := coalesce(v_opt_in,false);
  else
    update public.customers set
      name=new.customer_name,
      whatsapp_opt_in=whatsapp_opt_in or new.whatsapp_opt_in,
      consent_at=case when new.whatsapp_opt_in then now() else consent_at end,
      last_visit=new.created_at,
      total_visits=total_visits+1,
      total_orders=total_orders+1,
      updated_at=now()
    where id=v_customer_id;
    select whatsapp_opt_in into v_opt_in from public.customers where id=v_customer_id;
    new.whatsapp_opt_in := coalesce(v_opt_in,false);
  end if;

  new.customer_id := v_customer_id;
  new.returning_customer := coalesce(v_existing_visits,0)>=1;
  return new;
end $$;

create or replace function public.bt_after_order_record()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.customer_visits(customer_id,order_id,visited_at)
  values(new.customer_id,new.id,new.created_at) on conflict(order_id) do nothing;
  if new.returning_customer and new.whatsapp_opt_in then
    insert into public.whatsapp_message_queue(customer_id,order_id)
    values(new.customer_id,new.id) on conflict(order_id) do nothing;
  end if;
  return new;
end $$;

drop trigger if exists bt_order_customer on public.orders;
create trigger bt_order_customer before insert on public.orders
for each row execute function public.bt_after_order_customer();
drop trigger if exists bt_order_record on public.orders;
create trigger bt_order_record after insert on public.orders
for each row execute function public.bt_after_order_record();

create or replace function public.submit_gallery_photo(p_name text,p_caption text,p_object_path text)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid; v_count integer;
begin
  p_name:=btrim(coalesce(p_name,'')); p_caption:=nullif(left(btrim(coalesce(p_caption,'')),160),'');
  if length(p_name) not between 2 and 60 then raise exception 'Please enter your name'; end if;
  if p_object_path !~ '^incoming/[0-9a-fA-F-]{36}\.jpg$' then raise exception 'Invalid photo path'; end if;
  select count(*) into v_count from public.customer_gallery where created_at>now()-interval '1 hour';
  if v_count>=50 then raise exception 'Gallery submissions are temporarily limited'; end if;
  insert into public.customer_gallery(name,caption,object_path,status)
  values(p_name,p_caption,p_object_path,'pending') returning id into v_id;
  return v_id;
end $$;
revoke all on function public.submit_gallery_photo(text,text,text) from public;
grant execute on function public.submit_gallery_photo(text,text,text) to anon,authenticated;

-- Rebuild the public order RPC with explicit consent. Customers still cannot read
-- or mutate order/customer tables directly; the SECURITY DEFINER RPC validates
-- every item and calculates prices from the server-side menu.
drop function if exists public.place_order(text,text,int,text,jsonb);
create or replace function public.place_order(
  p_name text,p_phone text,p_table int,p_note text,p_items jsonb,p_whatsapp_opt_in boolean default false
)
returns table(o_code text,o_token uuid,o_total numeric)
language plpgsql security definer set search_path=public as $$
declare s public.shop_settings; v_oid uuid; v_total numeric:=0; it jsonb; pr public.products;
        v_price numeric; v_label text; v_qty int; v_n int; v_phone text;
begin
  select * into s from public.shop_settings where id=1;
  p_name:=btrim(coalesce(p_name,'')); v_phone:=public.bt_normalize_phone(p_phone);
  if length(p_name) not between 2 and 60 then raise exception 'Please enter your name'; end if;
  if v_phone !~ '^[6-9][0-9]{9}$' then raise exception 'Enter a valid 10-digit mobile number'; end if;
  if p_table is null or p_table<1 or p_table>s.table_count then raise exception 'Invalid table number'; end if;
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Your cart is empty'; end if;
  if jsonb_array_length(p_items) not between 1 and 40 then raise exception 'Your cart is empty'; end if;
  select count(*) into v_n from public.orders where customer_phone=v_phone and created_at>now()-interval '10 minutes';
  if v_n>=5 then raise exception 'Too many orders in a short time. Please ask our staff.'; end if;
  insert into public.orders(customer_name,customer_phone,table_no,note,whatsapp_opt_in)
  values(p_name,v_phone,p_table,left(btrim(coalesce(p_note,'')),200),coalesce(p_whatsapp_opt_in,false))
  returning id into v_oid;
  for it in select * from jsonb_array_elements(p_items) loop
    v_qty:=(it->>'qty')::int;
    if v_qty is null or v_qty<1 or v_qty>20 then raise exception 'Invalid quantity'; end if;
    select * into pr from public.products where id=(it->>'product_id')::uuid and is_available;
    if not found then raise exception 'An item is no longer available'; end if;
    v_label:=coalesce(it->>'variant',''); v_price:=null;
    select (e->>'price')::numeric into v_price from jsonb_array_elements(pr.prices) e
      where coalesce(e->>'label','')=v_label limit 1;
    if v_price is null then raise exception 'Invalid item option'; end if;
    insert into public.order_items(order_id,product_id,name,variant,unit_price,qty)
    values(v_oid,pr.id,pr.name,nullif(v_label,''),v_price,v_qty);
    v_total:=v_total+v_price*v_qty;
  end loop;
  update public.orders set total=v_total where id=v_oid;
  return query select o.code,o.track_token,o.total from public.orders o where o.id=v_oid;
end $$;
revoke all on function public.place_order(text,text,int,text,jsonb,boolean) from public;
grant execute on function public.place_order(text,text,int,text,jsonb,boolean) to anon,authenticated;
revoke all on public.customers,public.customer_visits,public.whatsapp_settings,public.whatsapp_message_queue,public.whatsapp_message_log from anon,authenticated;
grant select,insert,update,delete on public.customers,public.customer_visits,public.whatsapp_settings,public.whatsapp_message_queue,public.whatsapp_message_log to authenticated;
revoke all on public.customer_gallery from anon,authenticated;

-- Backfill existing order/customer history so the CRM starts with historical data.
insert into public.customers(name,phone_normalized,whatsapp_opt_in,first_visit,last_visit,total_visits,total_orders)
select max(customer_name), public.bt_normalize_phone(customer_phone), false,
       min(created_at), max(created_at), count(*)::int, count(*)::int
from public.orders
where public.bt_normalize_phone(customer_phone) ~ '^[6-9][0-9]{9}$'
group by public.bt_normalize_phone(customer_phone)
on conflict(phone_normalized) do update set
  first_visit=least(public.customers.first_visit,excluded.first_visit),
  last_visit=greatest(public.customers.last_visit,excluded.last_visit),
  total_visits=greatest(public.customers.total_visits,excluded.total_visits),
  total_orders=greatest(public.customers.total_orders,excluded.total_orders),
  updated_at=now();

update public.orders o set
  customer_id=c.id,
  returning_customer=exists(
    select 1 from public.orders earlier
    where public.bt_normalize_phone(earlier.customer_phone)=c.phone_normalized
      and (earlier.created_at,earlier.id)<(o.created_at,o.id)
  )
from public.customers c
where c.phone_normalized=public.bt_normalize_phone(o.customer_phone)
  and o.customer_id is distinct from c.id;

insert into public.customer_visits(customer_id,order_id,visited_at)
select o.customer_id,o.id,o.created_at from public.orders o
where o.customer_id is not null
on conflict(order_id) do nothing;

alter table public.customer_gallery enable row level security;
grant select,insert,update,delete on public.customer_gallery to authenticated;
grant select on public.customer_gallery to anon;
drop policy if exists customer_gallery_public_read on public.customer_gallery;
create policy customer_gallery_public_read on public.customer_gallery for select to anon,authenticated using(status='approved');
drop policy if exists customer_gallery_owner_all on public.customer_gallery;
create policy customer_gallery_owner_all on public.customer_gallery for all to authenticated using(public.is_owner()) with check(public.is_owner());

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('customer-gallery','customer-gallery',false,2097152,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types,public=false;
drop policy if exists customer_gallery_storage_read on storage.objects;
create policy customer_gallery_storage_read on storage.objects for select using(bucket_id='customer-gallery' and (public.is_owner() or exists(select 1 from public.customer_gallery g where g.object_path=name and g.status='approved')));
drop policy if exists customer_gallery_storage_insert on storage.objects;
create policy customer_gallery_storage_insert on storage.objects for insert to anon,authenticated
with check(bucket_id='customer-gallery' and (storage.foldername(name))[1]='incoming');
drop policy if exists customer_gallery_storage_delete on storage.objects;
create policy customer_gallery_storage_delete on storage.objects for delete to authenticated
using(bucket_id='customer-gallery' and public.is_owner());

alter table public.customers enable row level security;
alter table public.customer_visits enable row level security;
alter table public.whatsapp_settings enable row level security;
alter table public.whatsapp_message_queue enable row level security;
alter table public.whatsapp_message_log enable row level security;

drop policy if exists customers_owner_all on public.customers;
create policy customers_owner_all on public.customers for all to authenticated
  using(public.is_owner()) with check(public.is_owner());
drop policy if exists visits_owner_all on public.customer_visits;
create policy visits_owner_all on public.customer_visits for all to authenticated
  using(public.is_owner()) with check(public.is_owner());
drop policy if exists whatsapp_settings_owner_all on public.whatsapp_settings;
create policy whatsapp_settings_owner_all on public.whatsapp_settings for all to authenticated
  using(public.is_owner()) with check(public.is_owner());
drop policy if exists whatsapp_queue_owner_read on public.whatsapp_message_queue;
create policy whatsapp_queue_owner_read on public.whatsapp_message_queue for select to authenticated
  using(public.is_owner());
drop policy if exists whatsapp_log_owner_all on public.whatsapp_message_log;
create policy whatsapp_log_owner_all on public.whatsapp_message_log for all to authenticated
  using(public.is_owner()) with check(public.is_owner());

-- Public clients may submit an order only through place_order(). The service-role
-- Edge Function handles queue/log updates; no client policies are granted.

-- Realtime for owner dashboard updates (polling remains as a fallback).
do $$ declare t text; begin
  foreach t in array array['customers','customer_visits','whatsapp_settings','whatsapp_message_queue','whatsapp_message_log','customer_gallery'] loop
    begin execute format('alter publication supabase_realtime add table public.%I',t); exception when duplicate_object then null; end;
  end loop;
end $$;

drop trigger if exists whatsapp_settings_touch on public.whatsapp_settings;
create trigger whatsapp_settings_touch before update on public.whatsapp_settings
for each row execute function public.touch();
drop trigger if exists customers_touch on public.customers;
create trigger customers_touch before update on public.customers
for each row execute function public.touch();
