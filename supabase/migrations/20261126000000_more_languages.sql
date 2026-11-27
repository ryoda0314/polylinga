-- German, French and Russian as languages learned, added one at a time (German first).
-- A library sentence set gets their text language by language: the new columns stay empty until a sentence is
-- written in that language, and a way of saying only rains in a language once its sentences are marked there.
-- Until a language is ready it is offered to admins only (PREVIEW_TARGETS in src/lib/settings.ts).

-- The tables are in use: give up quickly rather than queue behind the app (rerun if it does).
set local lock_timeout = '5s';

alter table public.pl_sentences
  add column if not exists de text,
  add column if not exists fr text,
  add column if not exists ru text;

-- Every language check written as lang in ('ja', 'en', 'ko', 'zh') now takes the three new ones too.
do $$
declare
  c record;
  col text;
begin
  for c in
    select conrelid::regclass as tbl, conname, pg_get_constraintdef(oid) as def
    from pg_constraint
    where contype = 'c'
      and connamespace = 'public'::regnamespace
      and conrelid::regclass::text like 'pl\_%'
      and pg_get_constraintdef(oid) like '%''ja''::text, ''en''::text, ''ko''::text, ''zh''::text%'
  loop
    col := substring(c.def from '\(\((\w+) = ANY');
    if col is null then
      raise exception 'unexpected constraint % on %: %', c.conname, c.tbl, c.def;
    end if;
    execute format('alter table %s drop constraint %I', c.tbl, c.conname);
    execute format(
      'alter table %s add constraint %I check (%I in (''ja'', ''en'', ''ko'', ''zh'', ''de'', ''fr'', ''ru''))',
      c.tbl, c.conname, col
    );
  end loop;
end $$;
