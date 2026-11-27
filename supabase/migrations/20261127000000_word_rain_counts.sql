-- ことばの雨 chooses its word among the learner's own (could not guess, fixed in a correction, memoed) and the list in
-- src/lib/rain-words.json, and a word rains only once the library has enough split sentences with it. Those counts
-- come from here, per word, rather than from one capped list of rows that a busy word (haben, 가다) or a long memo
-- could crowd. The dictionary form is matched whatever its case: German nouns are named with their article and a
-- capital (der Hund), while a memo word may have been typed in lower case.
set local lock_timeout = '5s';

create index if not exists pl_sentence_parts_lower_base_idx on public.pl_sentence_parts (lang, lower(base));

create or replace function public.pl_part_counts(target text, bases text[])
returns table (base text, n bigint)
language sql stable
set search_path = public
as $$
  select min(p.base), count(distinct p.sentence_id)
  from pl_sentence_parts p
  join pl_sentences s on s.id = p.sentence_id and s.status = 'approved'
  where p.lang = target and lower(p.base) = any (select lower(b) from unnest(bases) as b)
  group by lower(p.base);
$$;

notify pgrst, 'reload schema';
