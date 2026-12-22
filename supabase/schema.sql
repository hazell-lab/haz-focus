-- hazfocus sync: run this once in the supabase sql editor.
-- every person only ever sees and changes their own rows.

create table if not exists public.records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('task', 'session', 'settings')),
  id text not null check (char_length(id) between 1 and 64),
  -- empty once the record is deleted, so nothing of it stays behind
  data jsonb check (octet_length(data::text) <= 20000),
  deleted boolean not null default false,
  -- when the person changed it, the newest change wins
  changed_at timestamptz not null,
  -- goes up with every write, so a device can ask for everything after the last one it saw
  rev bigint not null default 0,
  primary key (user_id, kind, id),
  check (deleted = (data is null))
);

create unique index if not exists records_user_rev on public.records (user_id, rev);
create sequence if not exists public.records_rev;

-- decide what happens to an incoming change
create or replace function public.records_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- a device with a clock that runs ahead must not win forever
  new.changed_at := least(new.changed_at, now());
  if tg_op = 'UPDATE' and new.changed_at <= old.changed_at then
    return null; -- what is saved is newer, keep it
  end if;
  -- one write at a time per person, so a lower number can never appear after a higher one
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  new.rev := nextval('public.records_rev');
  return new;
end $$;

-- a limit per person, so nobody can fill the database
create or replace function public.records_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.records where user_id = auth.uid()) > 20000 then
    raise exception 'too many records' using errcode = '54000';
  end if;
  return null;
end $$;

create or replace trigger records_before_write before insert or update on public.records
  for each row execute function public.records_before_write();
create or replace trigger records_limit after insert on public.records
  for each statement execute function public.records_limit();

-- without a policy that matches, no row can be read or written
alter table public.records enable row level security;

drop policy if exists "read own records" on public.records;
create policy "read own records" on public.records
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "add own records" on public.records;
create policy "add own records" on public.records
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "change own records" on public.records;
create policy "change own records" on public.records
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.records from anon, authenticated;
revoke all on sequence public.records_rev from anon, authenticated;
grant select, insert, update on public.records to authenticated;

-- lets a signed in person delete their own account, their records go with it
create or replace function public.delete_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;

revoke execute on function public.records_before_write() from public, anon, authenticated;
revoke execute on function public.records_limit() from public, anon, authenticated;
revoke execute on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;
