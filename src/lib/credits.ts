import quotes from "../../data/quotes/quotes.json";

/**
 * Who wrote the quotes and where each was checked, for the credits page.
 * Server only: importing this in a client component would ship every quote.
 */

export type Source = { label: string; url: string };
export type AuthorCredit = { author: string; translators: string[]; sources: Source[] };

// Names the citations shorten (or that aren't names at all).
const TRANSLATORS: Record<string, string | null> = {
  In: null,
  Hays: "Gregory Hays",
  "Bryant's": "William Cullen Bryant",
  "M. Palmer": "Martin Palmer",
  "Charlotte Kellogg": "Charlotte and Vernon Kellogg",
};

/** "Wikiquote: East of Eden (novel)"; other sources just by name. */
function sourceLabel(name: string, url: string) {
  if (name !== "Wikiquote") return name;
  const page = decodeURIComponent(url.split("/wiki/")[1] ?? "").replace(/_/g, " ");
  return page ? `${name}: ${page}` : name;
}

export const quoteCount = quotes.length;

/** Every author, A to Z. */
export function authorCredits(): AuthorCredit[] {
  const byAuthor = new Map<string, { translators: Set<string>; sources: Map<string, string> }>();
  for (const q of quotes) {
    const entry = byAuthor.get(q.author) ?? { translators: new Set(), sources: new Map() };
    const translator = q.translator && q.translator in TRANSLATORS ? TRANSLATORS[q.translator] : q.translator;
    if (translator) entry.translators.add(translator);
    entry.sources.set(q.source_url, sourceLabel(q.source_name, q.source_url));
    byAuthor.set(q.author, entry);
  }
  return [...byAuthor]
    .sort(([a], [b]) => a.localeCompare(b, "en"))
    .map(([author, { translators, sources }]) => ({
      author,
      translators: [...translators].sort(),
      sources: [...sources].map(([url, label]) => ({ url, label })),
    }));
}

/** The same list split by first letter, ignoring accents. */
export function authorsByLetter(): { letter: string; authors: AuthorCredit[] }[] {
  const groups = new Map<string, AuthorCredit[]>();
  for (const credit of authorCredits()) {
    const letter = credit.author.normalize("NFD")[0].toUpperCase();
    groups.set(letter, [...(groups.get(letter) ?? []), credit]);
  }
  return [...groups].map(([letter, authors]) => ({ letter, authors }));
}
