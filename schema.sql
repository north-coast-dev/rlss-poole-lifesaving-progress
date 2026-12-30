-- RLSS Poole Lifesaving Progress: starter schema.
-- Apply in a NEW Supabase project. Review with your data-protection lead before using real children's data.

create type public.app_role as enum ('trainer','parent','admin');
create type public.award_programme as enum ('Rookies','NLA');
create type public.attendance_status as enum ('present','absent','authorised_absence','late');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role public.app_role not null,
  created_at timestamptz not null default now()
);

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table public.children (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id),
  first_name text not null,
  last_name text not null,
  date_of_birth date,
  created_at timestamptz not null default now()
);

create table public.parent_child_links (
  parent_id uuid not null references public.profiles(id) on delete cascade,
  child_id uuid not null references public.children(id) on delete cascade,
  primary key(parent_id, child_id)
);

create table public.awards (
  id uuid primary key default gen_random_uuid(),
  programme public.award_programme not null,
  award_name text not null unique,
  sort_order int not null
);

create table public.award_sections (
  id uuid primary key default gen_random_uuid(),
  award_id uuid not null references public.awards(id) on delete cascade,
  section_number int not null check(section_number between 1 and 20),
  section_name text not null,
  unique(award_id, section_number)
);

create table public.child_awards (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete cascade,
  award_id uuid not null references public.awards(id),
  started_at date not null default current_date,
  completed_at date,
  is_active boolean not null default true,
  unique(child_id, id)
);
-- A child may have only one active award at a time.
create unique index one_active_award_per_child on public.child_awards(child_id) where is_active;

create table public.section_completions (
  child_award_id uuid not null references public.child_awards(id) on delete cascade,
  section_id uuid not null references public.award_sections(id),
  completed boolean not null default false,
  completed_by uuid references public.profiles(id),
  completed_at timestamptz,
  primary key(child_award_id, section_id)
);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id),
  session_name text not null,
  session_date date not null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  child_id uuid not null references public.children(id) on delete cascade,
  status public.attendance_status not null,
  note text,
  recorded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique(session_id, child_id)
);

create or replace function public.current_role()
returns public.app_role language sql stable security definer set search_path = public
as $$ select role from public.profiles where id = auth.uid() $$;

alter table public.profiles enable row level security;
alter table public.organisations enable row level security;
alter table public.children enable row level security;
alter table public.parent_child_links enable row level security;
alter table public.awards enable row level security;
alter table public.award_sections enable row level security;
alter table public.child_awards enable row level security;
alter table public.section_completions enable row level security;
alter table public.sessions enable row level security;
alter table public.attendance enable row level security;

-- Profiles: users can read their own profile; admins can manage all profiles.
create policy "profile self read" on public.profiles for select using (id = auth.uid() or public.current_role()='admin');
create policy "admin manages profiles" on public.profiles for all using (public.current_role()='admin') with check (public.current_role()='admin');

-- Trainers see all children platform-wide. Parents see only explicitly linked children.
create policy "trainer admin all children" on public.children for select using (public.current_role() in ('trainer','admin'));
create policy "parent linked children only" on public.children for select using (
  public.current_role()='parent' and exists (
    select 1 from public.parent_child_links l where l.child_id=children.id and l.parent_id=auth.uid()
  )
);
create policy "admin manages children" on public.children for all using (public.current_role()='admin') with check (public.current_role()='admin');

create policy "parent sees own links" on public.parent_child_links for select using (parent_id=auth.uid() or public.current_role() in ('trainer','admin'));
create policy "admin manages parent links" on public.parent_child_links for all using (public.current_role()='admin') with check (public.current_role()='admin');

create policy "signed in read awards" on public.awards for select using (auth.uid() is not null);
create policy "admin manages awards" on public.awards for all using (public.current_role()='admin') with check (public.current_role()='admin');
create policy "signed in read sections" on public.award_sections for select using (auth.uid() is not null);
create policy "admin manages sections" on public.award_sections for all using (public.current_role()='admin') with check (public.current_role()='admin');

-- Trainers/admins can read and update all award progress; parents can read linked child progress only.
create policy "trainer admin child awards" on public.child_awards for select using (public.current_role() in ('trainer','admin'));
create policy "parent linked award read" on public.child_awards for select using (
  public.current_role()='parent' and exists(select 1 from public.parent_child_links l where l.child_id=child_awards.child_id and l.parent_id=auth.uid())
);
create policy "trainer admin update awards" on public.child_awards for all using (public.current_role() in ('trainer','admin')) with check (public.current_role() in ('trainer','admin'));

create policy "trainer admin completion read" on public.section_completions for select using (public.current_role() in ('trainer','admin'));
create policy "parent linked completion read" on public.section_completions for select using (
  public.current_role()='parent' and exists (
    select 1 from public.child_awards ca join public.parent_child_links l on l.child_id=ca.child_id
    where ca.id=section_completions.child_award_id and l.parent_id=auth.uid()
  )
);
create policy "trainer admin completion write" on public.section_completions for all using (public.current_role() in ('trainer','admin')) with check (public.current_role() in ('trainer','admin'));

create policy "trainer admin sessions" on public.sessions for select using (public.current_role() in ('trainer','admin'));
create policy "trainer admin session write" on public.sessions for all using (public.current_role() in ('trainer','admin')) with check (public.current_role() in ('trainer','admin'));

create policy "trainer admin attendance read" on public.attendance for select using (public.current_role() in ('trainer','admin'));
create policy "parent linked attendance read" on public.attendance for select using (
  public.current_role()='parent' and exists(select 1 from public.parent_child_links l where l.child_id=attendance.child_id and l.parent_id=auth.uid())
);
create policy "trainer admin attendance write" on public.attendance for all using (public.current_role() in ('trainer','admin')) with check (public.current_role() in ('trainer','admin'));

create or replace view public.child_progress_summary
with (security_invoker = true) as
select c.id, c.first_name, c.last_name,
  a.award_name as active_award,
  coalesce(progress.completed, 0)::int as completed,
  coalesce(attendance.attendance_rate, 0)::int as attendance_rate
from public.children c
left join public.child_awards ca on ca.child_id=c.id and ca.is_active
left join public.awards a on a.id=ca.award_id
left join lateral (
  select count(*) filter (where sc.completed)::int as completed
  from public.section_completions sc
  where sc.child_award_id=ca.id
) progress on true
left join lateral (
  select case when count(*)=0 then 0
    else round(100.0 * count(*) filter (where att.status in ('present','late')) / count(*))::int
    end as attendance_rate
  from public.attendance att
  where att.child_id=c.id
) attendance on true;

-- Seed the 12 award levels and 20 generic sections per level.
insert into public.awards(programme, award_name, sort_order) values
('Rookies','Bronze 1',1),('Rookies','Bronze 2',2),('Rookies','Bronze 3',3),
('Rookies','Silver 1',4),('Rookies','Silver 2',5),('Rookies','Silver 3',6),
('Rookies','Gold 1',7),('Rookies','Gold 2',8),('Rookies','Gold 3',9),
('NLA','Bronze Star',10),('NLA','Bronze Certificate',11),('NLA','Bronze Medallion',12);

insert into public.award_sections(award_id, section_number, section_name)
select a.id, n, 'Section ' || n from public.awards a cross join generate_series(1,20) n;

-- IMPORTANT: create users through Supabase Auth, then have an administrator assign
-- profile roles and parent-child links. Never expose the service-role key in the browser.
