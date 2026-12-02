-- =====================================================================
--  BREW THEORY — complete Supabase database setup  (admin.sql)
--  Run ONCE in: Supabase Dashboard → SQL Editor → New query → paste → Run
--
--  STEP 1: change the 3 CHANGE_ME values in section 2 below.
--          (Do NOT commit your real values to GitHub — keep CHANGE_ME in the repo
--           and edit a private copy before running.)
--  STEP 2: Run. Everything is created: tables, security (RLS), storage,
--          realtime, the secret owner account and your starting menu.
--  Admin login in the website = Admin ID + Admin Key + Password (see README).
-- =====================================================================
create extension if not exists pgcrypto;

-- 1. PROFILES (links an auth user to the "owner" role) ------------------
create table if not exists public.profiles(
  id uuid primary key references auth.users(id) on delete cascade,
  admin_id text unique not null,
  role text not null default 'owner' check (role in ('owner')),
  created_at timestamptz not null default now());

-- 2. OWNER ACCOUNT — EDIT THESE THREE VALUES ----------------------------
do $$
declare
  v_admin_id  text := 'CHANGE_ME_ADMIN_ID';     -- letters, numbers, . _ -   e.g. brew-owner
  v_admin_key text := 'CHANGE_ME_ADMIN_KEY';    -- your secret admin key
  v_password  text := 'CHANGE_ME_PASSWORD';     -- your password (admin key + password: max 70 characters total)
  v_email text; v_uid uuid := gen_random_uuid();
begin
  if v_admin_id like 'CHANGE_ME%' or v_admin_key like 'CHANGE_ME%' or v_password like 'CHANGE_ME%' then
    raise exception 'Edit the CHANGE_ME values in section 2 of admin.sql before running it.';
  end if;
  if v_admin_id !~ '^[A-Za-z0-9._-]{3,40}$' then raise exception 'Admin ID: 3-40 letters, numbers, . _ - only'; end if;
  if length(v_admin_key)<8 or length(v_password)<8 then raise exception 'Admin key and password must each be at least 8 characters'; end if;
  if length(v_admin_key||'::'||v_password)>72 then raise exception 'Admin key + password are too long (max 70 characters together)'; end if;
  v_email := lower(v_admin_id)||'@admin.brewtheory.example';
  if exists(select 1 from auth.users where email=v_email) then raise exception 'This admin already exists. Remove it in Authentication → Users first.'; end if;
  insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,email_change,email_change_token_new,recovery_token)
  values('00000000-0000-0000-0000-000000000000',v_uid,'authenticated','authenticated',v_email,crypt(v_admin_key||'::'||v_password,gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','');
  insert into auth.identities(id,user_id,provider_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
  values(gen_random_uuid(),v_uid,v_uid::text,jsonb_build_object('sub',v_uid::text,'email',v_email),'email',now(),now(),now());
  insert into public.profiles(id,admin_id,role) values(v_uid,lower(v_admin_id),'owner');
end $$;

-- 3. TABLES --------------------------------------------------------------
create table if not exists public.shop_settings(
  id int primary key default 1 check (id=1),
  shop_name text not null default 'BREW THEORY',
  phone text not null, phone_display text, whatsapp text,
  address text not null, maps_url text,
  latitude double precision, longitude double precision,
  table_count int not null default 10 check (table_count between 1 and 200),
  moderate_reviews boolean not null default false);
create table if not exists public.categories(
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(name) between 1 and 60),
  icon text, note text, sort int not null default 0, created_at timestamptz not null default now());
create table if not exists public.products(
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  name text not null check (length(name) between 1 and 100),
  description text, image_url text,
  prices jsonb not null check (jsonb_typeof(prices)='array' and jsonb_array_length(prices)>0),  -- [{"label":"S","price":15},...]
  is_available boolean not null default true, sort int not null default 0, created_at timestamptz not null default now());
create sequence if not exists public.order_seq start 1001;
create table if not exists public.orders(
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('BT-'||nextval('public.order_seq')),
  track_token uuid not null default gen_random_uuid(),
  customer_name text not null, customer_phone text not null,
  table_no int not null check (table_no>=1), note text,
  total numeric(10,2) not null default 0,
  status text not null default 'pending' check (status in ('pending','accepted','preparing','ready','completed','rejected')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.order_items(
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  name text not null, variant text, unit_price numeric(10,2) not null, qty int not null check (qty between 1 and 20));
create table if not exists public.reviews(
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 2 and 40),
  rating smallint not null check (rating between 1 and 5),
  comment text not null check (length(comment) between 10 and 400),
  status text not null default 'published' check (status in ('published','pending','hidden')),
  created_at timestamptz not null default now());
create index if not exists orders_created_idx on public.orders(created_at desc);
create index if not exists order_items_order_idx on public.order_items(order_id);
create or replace function public.touch() returns trigger language plpgsql as $$ begin new.updated_at=now(); return new; end $$;
drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders for each row execute function public.touch();

-- 4. FUNCTIONS -----------------------------------------------------------
create or replace function public.is_owner() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from public.profiles where id=auth.uid() and role='owner') $$;

create or replace function public.place_order(p_name text,p_phone text,p_table int,p_note text,p_items jsonb)
returns table(o_code text,o_token uuid,o_total numeric) language plpgsql security definer set search_path=public as $$
declare s shop_settings; v_oid uuid; v_total numeric:=0; it jsonb; pr products; v_price numeric; v_label text; v_qty int; v_n int;
begin
  select * into s from shop_settings where id=1;
  p_name:=btrim(coalesce(p_name,'')); p_phone:=regexp_replace(coalesce(p_phone,''),'[^0-9]','','g');
  if length(p_phone)>10 then p_phone:=right(p_phone,10); end if;
  if length(p_name) not between 2 and 60 then raise exception 'Please enter your name'; end if;
  if p_phone !~ '^[6-9][0-9]{9}$' then raise exception 'Enter a valid 10-digit mobile number'; end if;
  if p_table is null or p_table<1 or p_table>s.table_count then raise exception 'Invalid table number'; end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 40 then raise exception 'Your cart is empty'; end if;
  select count(*) into v_n from orders where customer_phone=p_phone and created_at>now()-interval '10 minutes';
  if v_n>=5 then raise exception 'Too many orders in a short time. Please ask our staff.'; end if;
  insert into orders(customer_name,customer_phone,table_no,note) values(p_name,p_phone,p_table,left(btrim(coalesce(p_note,'')),200)) returning id into v_oid;
  for it in select * from jsonb_array_elements(p_items) loop
    v_qty:=(it->>'qty')::int;
    if v_qty is null or v_qty<1 or v_qty>20 then raise exception 'Invalid quantity'; end if;
    select * into pr from products where id=(it->>'product_id')::uuid and is_available;
    if not found then raise exception 'An item is no longer available'; end if;
    v_label:=coalesce(it->>'variant',''); v_price:=null;
    select (e->>'price')::numeric into v_price from jsonb_array_elements(pr.prices) e where coalesce(e->>'label','')=v_label limit 1;
    if v_price is null then raise exception 'Invalid item option'; end if;
    insert into order_items(order_id,product_id,name,variant,unit_price,qty) values(v_oid,pr.id,pr.name,nullif(v_label,''),v_price,v_qty);
    v_total:=v_total+v_price*v_qty;
  end loop;
  update orders set total=v_total where id=v_oid;
  return query select o.code,o.track_token,o.total from orders o where o.id=v_oid;
end $$;

create or replace function public.track_order(p_code text,p_token uuid)
returns table(o_status text,o_table int,o_total numeric) language sql security definer set search_path=public as
$$ select status,table_no,total from orders where code=p_code and track_token=p_token $$;

create or replace function public.submit_review(p_name text,p_rating int,p_comment text)
returns void language plpgsql security definer set search_path=public as $$
declare s shop_settings; v_n int;
begin
  select * into s from shop_settings where id=1;
  p_name:=btrim(coalesce(p_name,'')); p_comment:=btrim(coalesce(p_comment,''));
  if length(p_name) not between 2 and 40 then raise exception 'Please enter your name'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'Choose 1 to 5 stars'; end if;
  if length(p_comment) not between 10 and 400 then raise exception 'Review must be 10-400 characters'; end if;
  select count(*) into v_n from reviews where created_at>now()-interval '1 minute';
  if v_n>=10 then raise exception 'Too many reviews right now. Please try again later.'; end if;
  insert into reviews(name,rating,comment,status) values(p_name,p_rating,p_comment,case when s.moderate_reviews then 'pending' else 'published' end);
end $$;
grant execute on function public.is_owner(), public.place_order(text,text,int,text,jsonb), public.track_order(text,uuid), public.submit_review(text,int,text) to anon, authenticated;

-- 5. ROW LEVEL SECURITY ----------------------------------------------------
alter table public.profiles enable row level security;
alter table public.shop_settings enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.reviews enable row level security;
drop policy if exists profiles_self on public.profiles;       create policy profiles_self on public.profiles for select to authenticated using (id=auth.uid());
drop policy if exists settings_read on public.shop_settings;  create policy settings_read on public.shop_settings for select using (true);
drop policy if exists settings_owner on public.shop_settings; create policy settings_owner on public.shop_settings for update to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists cat_read on public.categories;          create policy cat_read on public.categories for select using (true);
drop policy if exists cat_owner on public.categories;         create policy cat_owner on public.categories for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists prod_read on public.products;           create policy prod_read on public.products for select using (true);
drop policy if exists prod_owner on public.products;          create policy prod_owner on public.products for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists orders_owner on public.orders;          create policy orders_owner on public.orders for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists items_owner on public.order_items;      create policy items_owner on public.order_items for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists rev_read on public.reviews;             create policy rev_read on public.reviews for select using (status='published');
drop policy if exists rev_owner on public.reviews;            create policy rev_owner on public.reviews for all to authenticated using (public.is_owner()) with check (public.is_owner());
revoke all on public.orders, public.order_items, public.profiles from anon;
-- Customers never read or write orders directly: they use place_order()/track_order() only.

-- 6. STORAGE (product images) ----------------------------------------------
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('product-images','product-images',true,2097152,array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
drop policy if exists pimg_read on storage.objects;   create policy pimg_read on storage.objects for select using (bucket_id='product-images');
drop policy if exists pimg_write on storage.objects;  create policy pimg_write on storage.objects for insert to authenticated with check (bucket_id='product-images' and public.is_owner());
drop policy if exists pimg_update on storage.objects; create policy pimg_update on storage.objects for update to authenticated using (bucket_id='product-images' and public.is_owner());
drop policy if exists pimg_delete on storage.objects; create policy pimg_delete on storage.objects for delete to authenticated using (bucket_id='product-images' and public.is_owner());

-- 7. REALTIME ----------------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['orders','products','categories','shop_settings','reviews'] loop
    begin execute format('alter publication supabase_realtime add table public.%I',t); exception when duplicate_object then null; end;
  end loop; end $$;

-- 8. SHOP SETTINGS (your existing details; edit any time in the admin panel) ---
insert into public.shop_settings(id,shop_name,phone,phone_display,whatsapp,address,maps_url,table_count)
values(1,'BREW THEORY','+919547683872','+91 95476 83872','919547683872','Tantigeria Towncolony, Midnapore, West Bengal, 721102','https://maps.app.goo.gl/gBGQ23kCGuXWJhdN6',10)  -- table_count: CHANGE to your real number of tables
on conflict (id) do nothing;
-- latitude / longitude are left empty on purpose: add them in the admin panel (Settings) for an exact pin.

-- 9. STARTING MENU (your current menu; manage it later from the admin panel) --------
do $$ begin if not exists(select 1 from public.categories) then
insert into public.categories(name,icon,note,sort) values('Grilled Sandwiches','🥪','3 layers',0);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Grilled Sandwiches'),'Chicken Sandwich','[{"label":"","price":70}]'::jsonb,0);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Grilled Sandwiches'),'Peri Peri Chicken Sandwich','[{"label":"","price":90}]'::jsonb,1);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Grilled Sandwiches'),'Chicken Cheese Sandwich','[{"label":"","price":90}]'::jsonb,2);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Grilled Sandwiches'),'Double Chicken Blast Sandwich','[{"label":"","price":99}]'::jsonb,3);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Grilled Sandwiches'),'Veg Cheese Sandwich','[{"label":"","price":65}]'::jsonb,4);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Grilled Sandwiches'),'Cheese Corn Sandwich','[{"label":"","price":70}]'::jsonb,5);
insert into public.categories(name,icon,note,sort) values('Fried','🍗','',1);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Fried'),'Chicken Pakoda','[{"label":"4 pcs","price":50},{"label":"7 pcs","price":80}]'::jsonb,0);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Fried'),'Chicken Popcorn','[{"label":"Half","price":80},{"label":"Full","price":150}]'::jsonb,1);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Fried'),'Chicken Nuggets','[{"label":"","price":100}]'::jsonb,2);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Fried'),'Chicken Cutlet','[{"label":"","price":40}]'::jsonb,3);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Fried'),'Vetki Fish Fry','[{"label":"","price":100},{"label":"","price":120}]'::jsonb,4);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Fried'),'Vetki Fish Finger','[{"label":"4 pcs","price":100},{"label":"6 pcs","price":150}]'::jsonb,5);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Fried'),'Mushroom Pakoda','[{"label":"","price":60}]'::jsonb,6);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Fried'),'French Fries','[{"label":"","price":80}]'::jsonb,7);
insert into public.categories(name,icon,note,sort) values('Pan Fried','🍳','',2);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Pan Fried'),'Chicken 65','[{"label":"","price":150}]'::jsonb,0);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Pan Fried'),'Cheese Corn Maggie','[{"label":"","price":65}]'::jsonb,1);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Pan Fried'),'Chicken Masala Maggie','[{"label":"","price":65}]'::jsonb,2);
insert into public.categories(name,icon,note,sort) values('Boiled','🌽','',3);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Boiled'),'Butter Pepper Corn','[{"label":"","price":40}]'::jsonb,0);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Boiled'),'Peri Peri Corn','[{"label":"","price":40}]'::jsonb,1);
insert into public.categories(name,icon,note,sort) values('Cold Coffee','iced','',4);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Cold Coffee'),'Classic Cold Coffee','[{"label":"","price":45}]'::jsonb,0);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Cold Coffee'),'Chocolate Cold Coffee','[{"label":"","price":55}]'::jsonb,1);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Cold Coffee'),'Ice Cream Cold Coffee','[{"label":"","price":60}]'::jsonb,2);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Cold Coffee'),'Special Cold Coffee','[{"label":"","price":80}]'::jsonb,3);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Cold Coffee'),'Cold Coffee (without sugar)','[{"label":"","price":50}]'::jsonb,4);
insert into public.categories(name,icon,note,sort) values('Shakes','shake','',5);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Shakes'),'Oreo Shake','[{"label":"","price":60}]'::jsonb,0);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Shakes'),'Mango Shake','[{"label":"","price":60}]'::jsonb,1);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Shakes'),'Chocolate Shake','[{"label":"","price":60}]'::jsonb,2);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Shakes'),'Oreo with Belgian Chocolate Shake','[{"label":"","price":80}]'::jsonb,3);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Shakes'),'Belgian Chocolate Shake','[{"label":"","price":80}]'::jsonb,4);
insert into public.categories(name,icon,note,sort) values('Mocktails','🍹','',6);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Mocktails'),'Virgin Mojito','[{"label":"","price":50}]'::jsonb,0);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Mocktails'),'Mint Mojito','[{"label":"","price":50}]'::jsonb,1);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Mocktails'),'Blue Lagoon','[{"label":"","price":50}]'::jsonb,2);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Mocktails'),'Jeera Masala','[{"label":"","price":50}]'::jsonb,3);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Mocktails'),'Fresh Lime Soda','[{"label":"","price":50}]'::jsonb,4);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Mocktails'),'Masala Cold Drink','[{"label":"","price":35}]'::jsonb,5);
insert into public.categories(name,icon,note,sort) values('Ice Cream','🍦','',7);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Ice Cream'),'Vanilla','[{"label":"","price":30}]'::jsonb,0);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Ice Cream'),'Mango','[{"label":"","price":30}]'::jsonb,1);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Ice Cream'),'Chocolate','[{"label":"","price":30}]'::jsonb,2);
insert into public.categories(name,icon,note,sort) values('Lassi','🥛','',8);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Lassi'),'Plain Lassi','[{"label":"","price":35}]'::jsonb,0);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Lassi'),'Dry Fruit Lassi','[{"label":"","price":60}]'::jsonb,1);
insert into public.categories(name,icon,note,sort) values('Hot Beverages','cup','S / M / L',9);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Hot Beverages'),'Adrak Elaichi Chai','[{"label":"S","price":15},{"label":"M","price":25},{"label":"L","price":35}]'::jsonb,0);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Hot Beverages'),'Green Tea','[{"label":"","price":20}]'::jsonb,1);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Hot Beverages'),'Green Tea with Honey / Jaggery','[{"label":"","price":30}]'::jsonb,2);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Hot Beverages'),'Coffee','[{"label":"","price":25},{"label":"","price":35}]'::jsonb,3);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Hot Beverages'),'Coffee (without sugar)','[{"label":"","price":25},{"label":"","price":35}]'::jsonb,4);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Hot Beverages'),'Special Coffee','[{"label":"","price":40}]'::jsonb,5);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Hot Beverages'),'Chocolate Coffee','[{"label":"","price":40}]'::jsonb,6);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Hot Beverages'),'Hot Chocolate','[{"label":"","price":45}]'::jsonb,7);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Hot Beverages'),'Black Coffee','[{"label":"","price":20}]'::jsonb,8);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Hot Beverages'),'Extra Hard','[{"label":"","price":10}]'::jsonb,9);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Hot Beverages'),'Espresso Single / Double','[{"label":"","price":20},{"label":"","price":40}]'::jsonb,10);
insert into public.categories(name,icon,note,sort) values('Add Ons','➕','',10);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Add Ons'),'Mayonnaise Dip','[{"label":"","price":5}]'::jsonb,0);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Add Ons'),'Parcel Charge','[{"label":"","price":5}]'::jsonb,1);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Add Ons'),'Extra Disposal','[{"label":"","price":2}]'::jsonb,2);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Add Ons'),'Extra Cheese','[{"label":"","price":15}]'::jsonb,3);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Add Ons'),'Extra Butter','[{"label":"","price":5}]'::jsonb,4);
insert into public.products(category_id,name,prices,sort) values((select id from public.categories where name='Add Ons'),'Extra Cream','[{"label":"","price":5}]'::jsonb,5);
end if; end $$;

-- DONE. Now follow README.md → Part 1 (connect the website).
