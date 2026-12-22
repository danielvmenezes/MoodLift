-- Journal entries can be formatted: they're stored as a small Markdown subset
-- (see src/lib/journal-format.ts). The app still stops at 1,000 characters of
-- text, but the formatting marks need room on top, so the stored text may be
-- longer. Matches JOURNAL_STORED_LIMIT in src/lib/journal.ts.
alter table public.journal_entries
  drop constraint journal_entries_text_check,
  add constraint journal_entries_text_check check (char_length(text) between 1 and 10000);
