create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  phone text unique not null,
  name text not null default 'Guest',
  created_at timestamptz not null default now()
);
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

create table public.host_phones (phone text primary key);
grant all on public.host_phones to service_role;
alter table public.host_phones enable row level security;

create table public.otps (phone text primary key, salt text not null, h text not null, exp timestamptz not null, tries int not null default 0, sent timestamptz not null default now());
grant all on public.otps to service_role;
alter table public.otps enable row level security;

create table public.listings (
  id serial primary key, host_phone text not null, title text not null, area text not null, city text not null,
  bedrooms int not null, capacity int not null, cleaning bigint not null default 0, cancel text not null,
  status text not null default 'live', blurb text not null default '', list_price bigint not null, paused boolean not null default false
);
grant select on public.listings to anon, authenticated;
grant all on public.listings to service_role;
alter table public.listings enable row level security;
create policy "Live listings are public" on public.listings for select to anon, authenticated using (status = 'live');
revoke select (host_phone) on public.listings from anon, authenticated;

create table public.pricing_policies (
  listing_id int primary key references public.listings(id) on delete cascade, version int not null default 1,
  floor bigint not null, band int not null default 10, auto_accept boolean not null default true,
  auto_counter boolean not null default true, review_wide boolean not null default false
);
grant all on public.pricing_policies to service_role;
alter table public.pricing_policies enable row level security;

create table public.bids (
  id serial primary key, guest_id uuid not null, listing_id int not null references public.listings(id), policy_version int,
  check_in date not null, check_out date not null, guests int not null, bid bigint not null, status text not null,
  price bigint, round int not null default 1, parent int, thread int, expires timestamptz not null, created_at timestamptz not null default now()
);
create index on public.bids(guest_id, created_at);
grant all on public.bids to service_role;
alter table public.bids enable row level security;

create table public.decisions (id serial primary key, bid_id int not null, outcome text not null, price bigint, reasons jsonb, audit jsonb, by text not null, created_at timestamptz not null default now());
grant all on public.decisions to service_role;
alter table public.decisions enable row level security;

create table public.holds (bid_id int primary key, listing_id int not null, check_in date not null, check_out date not null, expires timestamptz not null);
grant all on public.holds to service_role;
alter table public.holds enable row level security;

create table public.bookings (
  id serial primary key, ref text unique not null, bid_id int unique not null, guest_id uuid not null, listing_id int not null,
  host_phone text not null, check_in date not null, check_out date not null, nights int not null, price bigint not null,
  cleaning bigint not null, total bigint not null, fee bigint not null, intl_fee bigint not null default 0, status text not null,
  cancel text not null, created_at timestamptz not null default now()
);
grant all on public.bookings to service_role;
alter table public.bookings enable row level security;

create table public.payments (id serial primary key, booking_id int, method text not null, amount bigint not null, status text not null, ref text not null, created_at timestamptz not null default now());
grant all on public.payments to service_role;
alter table public.payments enable row level security;

create table public.payouts (id serial primary key, booking_id int unique not null, host_phone text not null, amount bigint not null, status text not null, scheduled date not null);
grant all on public.payouts to service_role;
alter table public.payouts enable row level security;

create table public.ledger (id serial primary key, txn text not null, account text not null, dir text not null check (dir in ('debit','credit')), amount bigint not null, ref text not null, created_at timestamptz not null default now());
grant all on public.ledger to service_role;
alter table public.ledger enable row level security;

create or replace function public.listing_available(_lid int, _ci date, _co date, _skip int default 0)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from bookings where listing_id=_lid and status<>'cancelled' and check_in<_co and check_out>_ci)
     and not exists (select 1 from holds where listing_id=_lid and expires>now() and bid_id<>_skip and check_in<_co and check_out>_ci)
$$;
grant execute on function public.listing_available(int, date, date, int) to anon, authenticated, service_role;

insert into public.host_phones values ('+2348000000001');
insert into public.listings (id, host_phone, title, area, city, bedrooms, capacity, cleaning, cancel, list_price, blurb) values
 (1,'+2348000000001','2-bed apartment, Lekki Phase 1','Lekki Phase 1','Lagos',2,4,1500000,'moderate',13900000,'Demo listing with power backup, Wi-Fi, water supply and security.'),
 (2,'+2348000000001','1-bed studio, Victoria Island','Victoria Island','Lagos',1,2,1000000,'flexible',8900000,'Demo listing with power backup, Wi-Fi, water supply and security.'),
 (3,'+2348000000001','3-bed duplex, Maitama','Maitama','Abuja',3,6,2000000,'strict',19800000,'Demo listing with power backup, Wi-Fi, water supply and security.'),
 (4,'+2348000000001','Serviced 2-bed, GRA','GRA Phase 2','Port Harcourt',2,4,1200000,'moderate',12000000,'Demo listing with power backup, Wi-Fi, water supply and security.');
select setval('public.listings_id_seq', 4);
insert into public.pricing_policies (listing_id, floor, band, review_wide) values
 (1,11120000,10,true),(2,7120000,10,false),(3,14850000,10,false),(4,9000000,10,true);