-- 浴びて分かるようになった語: when a word once marked 予想できなかった got its guess. stuck_at is cleared by that guess
-- (the word no longer rains first), so this keeps that it happened, and when, for 浴びる's first screen.
alter table public.pl_words add column if not exists guessed_at timestamptz;

notify pgrst, 'reload schema';
