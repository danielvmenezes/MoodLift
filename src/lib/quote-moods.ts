"use client";

import { useEffect, useState } from "react";
import { toMood, type Mood } from "./mood";

/** Which moods each quote helps, by quote id. */
export type QuoteMoods = Record<string, Mood[]>;

// Kept for the visit: tags rarely change, and the journal is opened often.
const known: QuoteMoods = {};

async function fetchQuoteMoods(ids: string[]): Promise<QuoteMoods> {
  // A plain request, like the quotes: the Supabase library is large.
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/quote_moods?select=quote_id,moods(slug)&quote_id=in.(${ids.join(",")})`,
    { headers: { apikey: key } },
  );
  if (!response.ok) throw new Error(`Quote moods request failed: ${response.status}`);
  const rows = (await response.json()) as { quote_id: number; moods: { slug: string } | null }[];
  const found: QuoteMoods = Object.fromEntries(ids.map((id) => [id, []]));
  for (const row of rows) {
    const mood = toMood(row.moods?.slug);
    if (mood) found[String(row.quote_id)]?.push(mood);
  }
  return found;
}

/**
 * The moods the given quotes help, from their tags. Null until they're known,
 * and if they can't be fetched (offline, say), so callers just leave mood out.
 * Bundled fallback quotes have no database id and no tags.
 */
export function useQuoteMoods(quoteIds: string[]): QuoteMoods | null {
  const ids = [...new Set(quoteIds.filter((id) => /^\d+$/.test(id)))].sort();
  const key = ids.join(",");
  // Bumped when a request comes back, so the cache is read again.
  const [, setLoaded] = useState(0);

  useEffect(() => {
    const missing = key ? key.split(",").filter((id) => !(id in known)) : [];
    if (missing.length === 0) return;
    let live = true;
    fetchQuoteMoods(missing).then(
      (found) => {
        Object.assign(known, found);
        if (live) setLoaded((n) => n + 1);
      },
      () => {}, // No tags: the filter stays hidden.
    );
    return () => {
      live = false;
    };
  }, [key]);

  if (!ids.every((id) => id in known)) return null;
  return Object.fromEntries(ids.map((id) => [id, known[id]]));
}
