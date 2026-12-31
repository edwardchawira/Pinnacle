alter table public.pinnacle_slots
  add column requirements text check (char_length(requirements) <= 1000);
