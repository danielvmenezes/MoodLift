// Load the screening pass's mood tags (data/quotes/mood-tags.json) into
// quote_moods as unreviewed rows (reviewed = false), for a person to check.
// Only quotes with no tags at all get rows, so tags someone has added, fixed
// or deleted are never touched.
//
//   node --env-file=.env.local scripts/quotes/load-mood-tags.ts
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { DATA, readJson } from "./common.ts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local.");
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const tags = readJson<Record<string, string[]>>(join(DATA, "mood-tags.json"));

const { data: moods, error: moodError } = await db.from("moods").select("id, slug");
if (moodError) throw moodError;
const moodId = new Map(moods.map((m) => [m.slug as string, m.id as number]));

// The API returns at most 1,000 rows per request, so page through.
async function all<T>(table: string, columns: string, order: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select(columns).order(order).range(from, from + 999);
    if (error) throw error;
    rows.push(...(data as T[]));
    if (data.length < 1000) return rows;
  }
}
const quoteId = new Map((await all<{ id: number; slug: string }>("quotes", "id, slug", "id")).map((q) => [q.slug, q.id]));
const tagged = new Set((await all<{ quote_id: number }>("quote_moods", "quote_id", "quote_id")).map((r) => r.quote_id));

const rows = Object.entries(tags).flatMap(([slug, list]) => {
  const id = quoteId.get(slug);
  if (id === undefined || tagged.has(id)) return [];
  return list.map((m) => {
    const mood = moodId.get(m);
    if (mood === undefined) throw new Error(`Unknown mood "${m}" on ${slug}`);
    return { quote_id: id, mood_id: mood, reviewed: false };
  });
});

for (let i = 0; i < rows.length; i += 500) {
  const { error } = await db.from("quote_moods").insert(rows.slice(i, i + 500));
  if (error) throw error;
}
console.log(`added ${rows.length} unreviewed tags; ${tagged.size} quotes already had tags and were left alone`);
