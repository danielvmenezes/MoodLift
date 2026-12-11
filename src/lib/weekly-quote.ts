import { cacheLife } from "next/cache";
import { MOODS, type Mood } from "./mood";
import { fallbackQuotes, type Quote } from "./quotes";
import { supabase } from "./supabase";
import { hash } from "./week";

export type WeeklyQuote = Quote & {
  /** The moods the quote is tagged as helping, in `MOODS` order. */
  moods: Mood[];
};

type Row = {
  id: number;
  text: string;
  form: "prose" | "verse";
  author: string;
  work: string | null;
  quote_moods: { moods: { slug: string } | null }[];
};

/**
 * The quote for week `week` ("2026-W51"): the same for everyone all week.
 * The week's hash picks a row by position in id order, so it only reads.
 */
export async function weeklyQuote(week: string): Promise<WeeklyQuote> {
  "use cache";
  const pick = hash(week);
  try {
    const { count, error } = await supabase.from("quotes").select("id", { count: "exact", head: true });
    if (error) throw error;
    if (!count) throw new Error("no quotes");
    const k = pick % count;
    const { data, error: rowError } = await supabase
      .from("quotes")
      .select("id, text, form, author, work, quote_moods(moods(slug))")
      .order("id")
      .range(k, k)
      .single<Row>();
    if (rowError) throw rowError;
    cacheLife("days");
    const slugs = new Set(data.quote_moods.map((t) => t.moods?.slug));
    return {
      id: String(data.id),
      text: data.text,
      form: data.form,
      author: data.author,
      work: data.work,
      moods: MOODS.filter((m) => slugs.has(m)),
    };
  } catch {
    // Offline: a bundled quote, and try the database again soon.
    cacheLife("minutes");
    return { ...fallbackQuotes[pick % fallbackQuotes.length], moods: [] };
  }
}
