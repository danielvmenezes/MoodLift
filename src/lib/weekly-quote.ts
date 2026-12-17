import { cacheLife } from "next/cache";
import { MOODS, type Mood } from "./mood";
import { fallbackQuotes, type Quote } from "./quotes";
import { supabase } from "./supabase";
import { hash } from "./week";
import { WEEKLY_PICKS } from "./weekly-picks";

export type WeeklyQuote = Quote & {
  /** The moods the quote is tagged as helping, in `MOODS` order. */
  moods: Mood[];
  /** Where a hand-picked quote comes from; automatic picks have none. */
  note?: string;
};

type Row = {
  id: number;
  text: string;
  form: "prose" | "verse";
  author: string;
  work: string | null;
  quote_moods: { moods: { slug: string } | null }[];
};

const COLUMNS = "id, text, form, author, work, quote_moods(moods(slug))";

function toWeekly({ id, text, form, author, work, quote_moods }: Row): WeeklyQuote {
  const slugs = new Set(quote_moods.map((t) => t.moods?.slug));
  return { id: String(id), text, form, author, work, moods: MOODS.filter((m) => slugs.has(m)) };
}

/**
 * The quote for week `week` ("2026-W51"): the same for everyone all week.
 * Hand-picked weeks come from `WEEKLY_PICKS`. For any other week, its hash
 * picks a row by position in id order, so it only reads.
 */
export async function weeklyQuote(week: string): Promise<WeeklyQuote> {
  "use cache";
  const pick = hash(week);
  const chosen = WEEKLY_PICKS[week];
  try {
    if (chosen) {
      const { data, error } = await supabase.from("quotes").select(COLUMNS).eq("slug", chosen.slug).maybeSingle<Row>();
      if (error) throw error;
      // A pick since removed from the table falls through to the automatic one.
      if (data) {
        cacheLife("days");
        return { ...toWeekly(data), note: chosen.note };
      }
    }
    const { count, error } = await supabase.from("quotes").select("id", { count: "exact", head: true });
    if (error) throw error;
    if (!count) throw new Error("no quotes");
    const k = pick % count;
    const { data, error: rowError } = await supabase
      .from("quotes")
      .select(COLUMNS)
      .order("id")
      .range(k, k)
      .single<Row>();
    if (rowError) throw rowError;
    cacheLife("days");
    return toWeekly(data);
  } catch {
    // Offline: a bundled quote, and try the database again soon.
    cacheLife("minutes");
    return { ...fallbackQuotes[pick % fallbackQuotes.length], moods: [] };
  }
}
