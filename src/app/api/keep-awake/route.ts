import { connection } from "next/server";
import { MOODS } from "@/lib/mood";
import { fetchRandomQuotes } from "@/lib/quotes";

/**
 * Called once a day by Vercel Cron (vercel.json). Supabase pauses free
 * projects that see too few queries in a week, so this makes a few. It only
 * reads public quotes, the same as any visitor, so it needs no secret.
 */
export async function GET() {
  await connection();
  try {
    for (const mood of MOODS) await fetchRandomQuotes(1, { mood });
    return Response.json({ ok: true });
  } catch {
    // A failed run shows up in Vercel's cron logs.
    return Response.json({ ok: false }, { status: 503 });
  }
}
