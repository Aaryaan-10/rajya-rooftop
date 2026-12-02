
-- =====================================================
-- RAJYA ROOFTOP
-- Initial Restaurant Database Schema
-- =====================================================

create extension if not exists pgcrypto;

-- ---------------- ENUM TYPES ----------------

create type public.staff_role as enum (
  'admin',
  'kitchen',
  'counter'
);

create type public.order_status as enum (
  'pending',
  'accepted',
  'preparing',
  'ready',
  'served',
  'completed',
  'cancelled'
);

create type public.payment_method as enum (
  'cash',
  'esewa',
  'fonepay',
  'khalti',
  'bank_transfer'
);

create type public.payment_status as enum (
  'pending',
  'verified',
  'failed',
  'refunded'
);

create type public.session_status as enum (
  'active',
  'closed'
);

-- ---------------- STAFF PROFILES ----------------

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role public.staff_role not null default 'counter',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------- RESTAURANT TABLES ----------------

create table public.restaurant_tables (
  id uuid primary key default gen_random_uuid(),
  table_code text not null unique,
  section text not null check (section in ('indoor', 'outdoor')),
  qr_token uuid not null unique default gen_random_uuid(),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------- MENU CATEGORIES ----------------

create table public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  display_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------- MENU ITEMS ----------------

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.menu_categories(id),
  name text not null,
  description text,
  price numeric(10,2) not null check (price >= 0),
  image_url text,
  available boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------- DINING SESSIONS ----------------

create table public.dining_sessions (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.restaurant_tables(id),
  status public.session_status not null default 'active',
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  opened_by uuid references public.profiles(id),
  closed_by uuid references public.profiles(id)
);

create unique index one_active_session_per_table
on public.dining_sessions(table_id)
where status = 'active';

-- ---------------- ORDERS ----------------

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity unique,
  session_id uuid references public.dining_sessions(id),
  table_id uuid references public.restaurant_tables(id),
  customer_name text,
  customer_phone text,
  order_type text not null default 'dine_in'
    check (order_type in ('dine_in', 'delivery')),
  status public.order_status not null default 'pending',
  subtotal numeric(10,2) not null default 0 check (subtotal >= 0),
  discount numeric(10,2) not null default 0 check (discount >= 0),
  total numeric(10,2) not null default 0 check (total >= 0),
  special_instructions text,
  idempotency_key uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id)
);

-- ---------------- ORDER ITEMS ----------------

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id),
  item_name text not null,
  unit_price numeric(10,2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  line_total numeric(10,2) not null check (line_total >= 0),
  special_instructions text,
  created_at timestamptz not null default now()
);

-- ---------------- PAYMENTS ----------------

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references public.dining_sessions(id),
  order_id uuid references public.orders(id),
  method public.payment_method not null,
  status public.payment_status not null default 'pending',
  amount numeric(10,2) not null check (amount > 0),
  transaction_reference text,
  verified_by uuid references public.profiles(id),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------- SESSION BILLS ----------------

create table public.session_bills (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique references public.dining_sessions(id),
  subtotal numeric(10,2) not null default 0,
  discount numeric(10,2) not null default 0,
  total numeric(10,2) not null default 0,
  paid_amount numeric(10,2) not null default 0,
  balance numeric(10,2) not null default 0,
  generated_at timestamptz not null default now(),
  generated_by uuid references public.profiles(id)
);

-- ---------------- ORDER EVENTS ----------------

create table public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  old_status public.order_status,
  new_status public.order_status not null,
  changed_by uuid references public.profiles(id),
  note text,
  created_at timestamptz not null default now()
);

-- ---------------- INDEXES ----------------

create index orders_status_idx
on public.orders(status);

create index orders_created_at_idx
on public.orders(created_at desc);

create index orders_session_idx
on public.orders(session_id);

create index order_items_order_idx
on public.order_items(order_id);

create index payments_session_idx
on public.payments(session_id);

create index sessions_table_idx
on public.dining_sessions(table_id);

create index menu_items_category_idx
on public.menu_items(category_id);

-- ---------------- UPDATED AT TRIGGER ----------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger menu_items_updated_at
before update on public.menu_items
for each row execute function public.set_updated_at();

create trigger orders_updated_at
before update on public.orders
for each row execute function public.set_updated_at();

-- ---------------- ENABLE ROW LEVEL SECURITY ----------------

alter table public.profiles enable row level security;
alter table public.restaurant_tables enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.dining_sessions enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.session_bills enable row level security;
alter table public.order_events enable row level security;

-- ---------------- INSERT RESTAURANT TABLES ----------------

insert into public.restaurant_tables (table_code, section)
values
('OUT-01', 'outdoor'),
('OUT-02', 'outdoor'),
('OUT-03', 'outdoor'),
('OUT-04', 'outdoor'),
('OUT-05', 'outdoor'),
('OUT-06', 'outdoor'),
('OUT-07', 'outdoor'),
('OUT-08', 'outdoor'),
('IN-01', 'indoor'),
('IN-02', 'indoor'),
('IN-03', 'indoor'),
('IN-04', 'indoor'),
('IN-05', 'indoor'),
('IN-06', 'indoor'),
('IN-07', 'indoor'),
('IN-08', 'indoor'),
('IN-09', 'indoor');

-- ---------------- INSERT SAMPLE CATEGORIES ----------------

insert into public.menu_categories (name, display_order)
values
('Mo:Mo', 1),
('Noodles', 2),
('Snacks', 3),
('Rice', 4),
('Drinks', 5);

-- =====================================================
-- END OF INITIAL SCHEMA
-- =====================================================
