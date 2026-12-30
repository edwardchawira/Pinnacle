-- Website content edited in the admin portal. Each save adds a version, so earlier ones can be restored.
create table public.pinnacle_content (
  version integer primary key check (version > 0),
  data jsonb not null,
  saved_at timestamptz not null default now()
);

alter table public.pinnacle_content enable row level security;
revoke all on public.pinnacle_content from public, anon, authenticated;
grant select, insert on public.pinnacle_content to service_role;

-- Photos are publicly readable. Only the website's server can upload them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pinnacle-images', 'pinnacle-images', true, 3145728, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- The longest booking is now set per service in the admin portal, so remove the fixed four-hour limit.
do $$
declare rule text;
begin
  for rule in
    select conname from pg_constraint
    where conrelid = 'public.pinnacle_slots'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%email is null%'
  loop
    execute format('alter table public.pinnacle_slots drop constraint %I', rule);
  end loop;
end $$;
