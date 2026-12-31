-- Initial schema for RLSS Poole Lifesaving Progress.
-- Run once in Supabase SQL Editor. Do not add children's data until access
-- policies have been independently reviewed and tested.

create extension if not exists pgcrypto;

create table if not exists public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'parent' check (role in ('parent','trainer','admin')),
  organisation_id uuid references public.organisations(id),
  created_at timestamptz not null default now()
);

create table if not exists public.children (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  date_of_birth date,
  organisation_id uuid references public.organisations(id),
  created_at timestamptz not null default now()
);

create table if not exists public.child_parents (
  child_id uuid not null references public.children(id) on delete cascade,
  parent_id uuid not null references public.profiles(id) on delete cascade,
  primary key (child_id,parent_id)
);

create table if not exists public.awards (
  id uuid primary key default gen_random_uuid(),
  programme text not null,
  award_name text not null,
  display_order integer not null,
  unique (programme,award_name)
);

create table if not exists public.award_sections (
  id uuid primary key default gen_random_uuid(),
  award_id uuid not null references public.awards(id) on delete cascade,
  section_number integer not null,
  section_name text not null,
  unique (award_id,section_number)
);

create table if not exists public.child_awards (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete cascade,
  award_id uuid not null references public.awards(id),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  is_active boolean not null default true
);
create unique index if not exists one_active_award_per_child
on public.child_awards(child_id) where is_active = true;

create table if not exists public.section_completions (
  id uuid primary key default gen_random_uuid(),
  child_award_id uuid not null references public.child_awards(id) on delete cascade,
  section_id uuid not null references public.award_sections(id),
  completed boolean not null default false,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now(),
  unique (child_award_id,section_id)
);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete cascade,
  session_date date not null,
  status text not null check (status in ('Present','Absent','Authorised absence','Late')),
  notes text,
  recorded_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete cascade,
  achievement_name text not null,
  achievement_date date not null default current_date,
  notes text,
  recorded_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'); $$;

create or replace function public.is_trainer_or_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = auth.uid() and role in ('trainer','admin')); $$;

create or replace function public.is_parent_of(target_child uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.child_parents where child_id = target_child and parent_id = auth.uid()); $$;

alter table public.organisations enable row level security;
alter table public.profiles enable row level security;
alter table public.children enable row level security;
alter table public.child_parents enable row level security;
alter table public.awards enable row level security;
alter table public.award_sections enable row level security;
alter table public.child_awards enable row level security;
alter table public.section_completions enable row level security;
alter table public.attendance enable row level security;
alter table public.achievements enable row level security;

-- Drop/recreate named policies so this script can be run again.
do $$ declare p record; begin
  for p in select schemaname, tablename, policyname from pg_policies
    where schemaname = 'public'
      and tablename in ('organisations','profiles','children','child_parents','awards','award_sections','child_awards','section_completions','attendance','achievements')
  loop
    execute format('drop policy if exists %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
end $$;

create policy "Admins manage organisations" on public.organisations for all using (public.is_admin()) with check (public.is_admin());
create policy "Users view own profile" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "Admins manage profiles" on public.profiles for all using (public.is_admin()) with check (public.is_admin());
create policy "Trainers and admins view all children" on public.children for select using (public.is_trainer_or_admin());
create policy "Parents view linked children" on public.children for select using (public.is_parent_of(id));
create policy "Admins manage children" on public.children for all using (public.is_admin()) with check (public.is_admin());
create policy "Parents view own links" on public.child_parents for select using (parent_id = auth.uid() or public.is_trainer_or_admin());
create policy "Admins manage parent links" on public.child_parents for all using (public.is_admin()) with check (public.is_admin());
create policy "Signed in users view awards" on public.awards for select to authenticated using (true);
create policy "Admins manage awards" on public.awards for all using (public.is_admin()) with check (public.is_admin());
create policy "Signed in users view sections" on public.award_sections for select to authenticated using (true);
create policy "Admins manage sections" on public.award_sections for all using (public.is_admin()) with check (public.is_admin());
create policy "Trainers and admins view child awards" on public.child_awards for select using (public.is_trainer_or_admin());
create policy "Parents view linked child awards" on public.child_awards for select using (public.is_parent_of(child_id));
create policy "Trainers and admins manage child awards" on public.child_awards for all using (public.is_trainer_or_admin()) with check (public.is_trainer_or_admin());
create policy "Trainers and admins view section progress" on public.section_completions for select using (public.is_trainer_or_admin());
create policy "Parents view linked child progress" on public.section_completions for select using (exists (select 1 from public.child_awards ca where ca.id = child_award_id and public.is_parent_of(ca.child_id)));
create policy "Trainers and admins update section progress" on public.section_completions for all using (public.is_trainer_or_admin()) with check (public.is_trainer_or_admin());
create policy "Trainers and admins view attendance" on public.attendance for select using (public.is_trainer_or_admin());
create policy "Parents view linked child attendance" on public.attendance for select using (public.is_parent_of(child_id));
create policy "Trainers and admins manage attendance" on public.attendance for all using (public.is_trainer_or_admin()) with check (public.is_trainer_or_admin());
create policy "Trainers and admins view achievements" on public.achievements for select using (public.is_trainer_or_admin());
create policy "Parents view linked child achievements" on public.achievements for select using (public.is_parent_of(child_id));
create policy "Trainers and admins manage achievements" on public.achievements for all using (public.is_trainer_or_admin()) with check (public.is_trainer_or_admin());

insert into public.awards (programme,award_name,display_order) values
('Rookies','Bronze 1',1),('Rookies','Bronze 2',2),('Rookies','Bronze 3',3),
('Rookies','Silver 1',4),('Rookies','Silver 2',5),('Rookies','Silver 3',6),
('Rookies','Gold 1',7),('Rookies','Gold 2',8),('Rookies','Gold 3',9),
('NLA','Bronze Star',10),('NLA','Bronze Certificate',11),('NLA','Bronze Medallion',12)
on conflict (programme,award_name) do nothing;

insert into public.award_sections (award_id,section_number,section_name)
select a.id, n, 'Section ' || n from public.awards a cross join generate_series(1,20) n
on conflict (award_id,section_number) do nothing;

create or replace view public.child_progress_summary
with (security_invoker = true) as
select
  c.id,
  c.full_name,
  ca.award_id,
  a.award_name as active_award,
  coalesce(count(sc.id) filter (where sc.completed),0)::integer as completed_sections,
  case when count(att.id) filter (where att.status in ('Present','Late','Absent','Authorised absence')) = 0 then null
       else round(100.0 * count(att.id) filter (where att.status in ('Present','Late')) /
         nullif(count(att.id) filter (where att.status in ('Present','Late','Absent','Authorised absence')),0)) end as attendance_rate
from public.children c
left join public.child_awards ca on ca.child_id = c.id and ca.is_active
left join public.awards a on a.id = ca.award_id
left join public.section_completions sc on sc.child_award_id = ca.id
left join public.attendance att on att.child_id = c.id
group by c.id, c.full_name, ca.award_id, a.award_name;
