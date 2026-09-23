-- ============================================================
-- CSED Vault — Database Schema (Supabase / Postgres)
-- Migration: 001_schema.sql
--
-- Run this in Supabase SQL Editor to initialize the database.
-- ============================================================

-- Enable UUID generation
create extension if not exists "uuid-ossp";

-- ============================================================
-- SUBJECTS
-- Managed by admins only. Students cannot create/propose.
-- ============================================================
create table public.subjects (
  id          uuid primary key default uuid_generate_v4(),
  name        text not null,
  code        text not null,
  description text,
  created_at  timestamptz not null default now()
);

-- ============================================================
-- UNITS
-- Sub-scope within a subject (lecture, chapter, topic).
-- Pre-populated by admins, editable by moderators.
-- ============================================================
create table public.units (
  id          uuid primary key default uuid_generate_v4(),
  subject_id  uuid not null references public.subjects(id) on delete cascade,
  title       text not null,
  order_index integer not null default 0,
  created_at  timestamptz not null default now()
);

-- ============================================================
-- USER_ROLES
-- Minimal role system — admin or moderator.
-- Promoted manually via Supabase dashboard.
-- ============================================================
create table public.user_roles (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  role     text not null check (role in ('admin', 'moderator'))
);

-- ============================================================
-- POSTS
-- Two types: resource (link) and advice (free text).
-- ANONYMITY: submitter_id is NULL for anonymous posts.
-- No identity stored anywhere — one-way door at submission.
-- ============================================================
create table public.posts (
  id             uuid primary key default uuid_generate_v4(),
  subject_id     uuid not null references public.subjects(id) on delete cascade,
  -- NULL unit_id means "general / subject-agnostic"
  unit_id        uuid references public.units(id) on delete set null,
  type           text not null check (type in ('resource', 'advice')),
  -- Resource-specific fields
  url            text,
  link_title     text,
  thumbnail_url  text,
  -- Shared content
  blurb          text not null,
  -- NULL = anonymous post; anonymity is permanent and irrevocable
  submitter_id   uuid references auth.users(id) on delete set null,
  -- Voting counters (denormalized for read performance)
  upvotes        integer not null default 0,
  downvotes      integer not null default 0,
  -- Moderation
  flag_count     integer not null default 0,
  hidden         boolean not null default false,
  created_at     timestamptz not null default now()
);

-- ============================================================
-- VOTES
-- One vote per user per post (+1 upvote / -1 downvote).
-- ============================================================
create table public.votes (
  id       uuid primary key default uuid_generate_v4(),
  post_id  uuid not null references public.posts(id) on delete cascade,
  user_id  uuid not null references auth.users(id) on delete cascade,
  value    smallint not null check (value in (1, -1)),
  unique(post_id, user_id)
);

-- ============================================================
-- FLAGS
-- One flag per user per post.
-- Auto-hide fires when flag_count >= 5.
-- ============================================================
create table public.flags (
  id       uuid primary key default uuid_generate_v4(),
  post_id  uuid not null references public.posts(id) on delete cascade,
  user_id  uuid not null references auth.users(id) on delete cascade,
  unique(post_id, user_id)
);

-- ============================================================
-- AUTO-HIDE TRIGGER
-- Keeps flag_count in sync and hides post at threshold.
-- ============================================================
create or replace function public.handle_flag_inserted()
returns trigger language plpgsql security definer as $$
declare
  v_count integer;
begin
  select count(*) into v_count from public.flags where post_id = new.post_id;
  update public.posts
  set flag_count = v_count,
      hidden = v_count >= 5
  where id = new.post_id;
  return new;
end;
$$;

create trigger on_flag_inserted
  after insert on public.flags
  for each row execute procedure public.handle_flag_inserted();

-- Keep upvotes/downvotes counters in sync with votes table
create or replace function public.handle_vote_change()
returns trigger language plpgsql security definer as $$
begin
  update public.posts
  set
    upvotes   = (select count(*) from public.votes where post_id = coalesce(new.post_id, old.post_id) and value = 1),
    downvotes = (select count(*) from public.votes where post_id = coalesce(new.post_id, old.post_id) and value = -1)
  where id = coalesce(new.post_id, old.post_id);
  return coalesce(new, old);
end;
$$;

create trigger on_vote_change
  after insert or update or delete on public.votes
  for each row execute procedure public.handle_vote_change();

-- ============================================================
-- LEADERBOARD VIEW
-- Only identified (non-anonymous), non-hidden posts count.
-- ============================================================
create or replace view public.leaderboard as
  select
    p.submitter_id,
    count(*) as post_count
  from public.posts p
  where p.submitter_id is not null
    and p.hidden = false
  group by p.submitter_id
  order by post_count desc;

-- ============================================================
-- HELPER FUNCTIONS FOR RLS
-- ============================================================
create or replace function public.is_admin()
returns boolean language sql security definer as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.is_moderator()
returns boolean language sql security definer as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role in ('admin', 'moderator')
  );
$$;

-- ============================================================
-- ROW LEVEL SECURITY POLICIES
-- Rules enforced at the DB layer — hold even if frontend bypassed.
-- ============================================================

-- SUBJECTS
alter table public.subjects enable row level security;
create policy "subjects_read_all"    on public.subjects for select using (true);
create policy "subjects_admin_write" on public.subjects for all    using (public.is_admin());

-- UNITS
alter table public.units enable row level security;
create policy "units_read_all"    on public.units for select using (true);
create policy "units_admin_write" on public.units for all    using (public.is_admin());

-- POSTS
alter table public.posts enable row level security;
create policy "posts_read_visible"         on public.posts for select using (hidden = false or public.is_moderator());
create policy "posts_insert_authenticated" on public.posts for insert with check (auth.uid() is not null);
create policy "posts_moderator_update"     on public.posts for update using (public.is_moderator());
create policy "posts_moderator_delete"     on public.posts for delete using (public.is_moderator());

-- VOTES
alter table public.votes enable row level security;
create policy "votes_read_all"    on public.votes for select using (true);
create policy "votes_insert_own"  on public.votes for insert with check (auth.uid() = user_id);
create policy "votes_delete_own"  on public.votes for delete using (auth.uid() = user_id);
create policy "votes_update_own"  on public.votes for update using (auth.uid() = user_id);

-- FLAGS
alter table public.flags enable row level security;
create policy "flags_read_moderator" on public.flags for select using (public.is_moderator());
create policy "flags_insert_own"     on public.flags for insert with check (auth.uid() = user_id);

-- USER_ROLES
alter table public.user_roles enable row level security;
create policy "roles_read_own"     on public.user_roles for select using (auth.uid() = user_id);
create policy "roles_admin_manage" on public.user_roles for all    using (public.is_admin());

-- ============================================================
-- SEED DATA — Example CS subjects
-- Edit / replace to match your department's actual courses.
-- ============================================================
insert into public.subjects (name, code, description) values
  ('Data Structures', 'CS201', 'Arrays, linked lists, trees, graphs, heaps, and their algorithms'),
  ('Algorithms', 'CS301', 'Complexity analysis, sorting, searching, graph algorithms, dynamic programming'),
  ('Operating Systems', 'CS401', 'Processes, threads, memory management, file systems, scheduling'),
  ('Computer Networks', 'CS402', 'TCP/IP, HTTP, DNS, routing protocols, network security fundamentals'),
  ('Database Systems', 'CS403', 'SQL, relational model, indexing, transactions, normalization'),
  ('Software Engineering', 'CS404', 'SDLC, design patterns, testing, version control, agile practices'),
  ('Computer Architecture', 'CS302', 'CPU design, memory hierarchy, instruction sets, pipelining'),
  ('Theory of Computation', 'CS303', 'Automata theory, formal languages, Turing machines, complexity classes');
