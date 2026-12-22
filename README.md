# MoodLift

A small web app that shows one uplifting quote at a time. Tap the circle for another quote, tap undo to go back, open the journal to write a few lines about how you're doing, or check in with how you feel. Built with Next.js 16 (App Router, TypeScript), backed by Supabase and deployed on Vercel.

## Running locally

```bash
npm install
npm run dev   # http://localhost:3000
```

Create `.env.local` with the project's Supabase URL and publishable key (Supabase dashboard → Project Settings → API Keys):

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Without them the page still works and shows a small bundled set of quotes.

## Checks

```bash
npm run lint
npx tsc --noEmit
npm run build
npx playwright test                  # all viewports; reuses a running `npm run dev`
npx playwright test --project=mobile # one viewport
```

The e2e suite pins down the layout: on screens at least 640px tall the quote page never scrolls, the card and buttons never move between quotes, quotes stay legible over the animated background, and every quote in the data set fits the smallest (320×640) card. Shorter screens (landscape phones, 200% zoom) keep the card at a readable size and scroll instead, so nothing ends up under the nav.

Interface details worth keeping: hover styles only apply on devices that can hover, keyboard focus stops above the floating nav, glass controls keep a visible edge in forced-colours mode, and deleting a journal entry asks first (a double click can't confirm it). Profile has a "Pause moving background" switch that holds the waves and the orb's glow still, for anyone who wants that without turning on reduced motion system-wide. Type sizes (`--text-*`, in rem so they follow the browser's text size) and white tints (`--fill-*`, `--border-*`) are tokens in `globals.css`; mood tints are set once per `data-level` and picked up as `var(--level)`.

## Journal

Every journal entry starts from a quote. Tapping **Journal** under a quote opens a sheet with that quote and one text box ("What's on your mind?") that holds up to 1,000 characters, with a live counter. Unsaved text is kept as a draft for that quote until it's saved or another quote is journalled. Tapping Journal on the same quote again starts a new entry.

Entries can be formatted, much like Apple Notes. The **Aa** button above the text opens a panel with Title, Heading, Subheading and Body; bold, italic, underline and strikethrough (⌘B, ⌘I and ⌘U work too); and bulleted, dashed and numbered lists. A button beside it starts a checklist. Markdown shortcuts work as you type (`# `, `## `, `* `, `- `, `1. `, `[ ] `, `**bold**`), and Return carries a list on. A blank item ends it. Checklist items can be ticked in the saved entry without it counting as an edit. The editor is [Lexical](https://lexical.dev) (`src/components/RichEntryEditor.tsx`), loaded only when the sheet or an edit opens, so it isn't in any page's first load.

Entries are stored as a small Markdown subset in the same `text` field, so old plain entries still read the same. The syntax: `#`/`##`/`###` for the three heading styles, `**bold**`, `*italic*`, `++underline++`, `~~strike~~`, `* ` bullets, `- ` dashes, `1. ` numbers, and `- [ ] `/`- [x] ` checklist items. `src/lib/journal-format.ts` reads it into blocks that are rendered as React elements, never as HTML. The 1,000-character limit counts what's shown, not the formatting marks; the stored text can be up to 10,000 characters (`JOURNAL_STORED_LIMIT`, and the `journal_entries` check in `supabase/migrations/20261222000000_journal_entry_formatting.sql`). A dashed list typed directly under a bulleted one joins it, as Lexical keeps one marker per list.

`/journal` (the Journal tab) lists past entries the way Notes does, so a screen holds six or more:
- **Rows.** Each entry is a short row showing:
  - its first line as a title;
  - the time and a one-line preview (the next line, or the quote for a one-line entry), plus how many checklist items are left to do;
  - the quote's author.
- **Sections.** Rows sit under Today, Yesterday, Previous 7 days, Previous 30 days, then one section per month.
- **Search** goes through the text, the quote and its author, ignoring case and accents.
- **Mood chips** keep the entries whose quote helps that mood. The tags are fetched from `quote_moods` (`src/lib/quote-moods.ts`); offline, the chips don't show.

Tapping a row opens the entry in a sheet (`EntrySheet.tsx`) with its full quote and formatting, where it can be edited (the quote stays fixed), deleted, or have its checklist ticked. There's no way to start an entry there. The list's sorting and summaries are plain functions in `src/lib/journal-list.ts`.

Entries and the draft are kept in the browser's `localStorage` (`src/lib/journal.ts`). Without an account they stay on that device; signed in, entries are also saved to the account (see [Accounts](#accounts)). Drafts never leave the device.

## Mood check-in and Profile

The first time the app opens each day, a two-screen check-in asks how you feel (Great, Good, Okay, Low or Rough) and then what's behind it (up to two reasons). It can be skipped for the day. Each account on a device is asked separately, so someone signing in after another person has checked in or skipped is still asked, and a tab left open overnight asks again when it's next brought to the front. The same goes for the rest of what depends on the day (today's mood and its colour, the welcome screen without an account), via `useToday` in `src/lib/day.ts`. Profile (in the bottom nav) shows today's mood, the path it took if you checked in again, and the last seven days, and has a button to update your mood when it changes.

The answers become one of the four moods in `public.moods` (`src/lib/mood.ts`):

- Great and Good get no mood; they ask what's helping instead.
- For Okay, Low and Rough, each reason adds weight to one or two moods (for example "Worried about what's coming" adds anxiety 2 and overwhelm 1). The highest total wins, and a tie goes to the mood the first-picked reason weights most. "Not sure" gives no mood.
- The overall answer sets the intensity: Okay is mild, Low moderate, Rough strong.

Check-ins are kept in the browser's `localStorage` (`src/lib/checkins.ts`), and in the account of whoever is signed in.

While today's latest check-in has a mood, the quote page only shows quotes tagged as helping it (`random_quotes_for_mood` in Supabase). The mood is also kept in a `moodlift-mood` cookie until midnight, so the server can pick a matching first quote. Without an account, the rest of the check-in is never sent. With no mood (Great, Good, "Not sure" or skipped), quotes come from the whole set.

The mood also shifts the accent colour and the waves: blue for anxious, green for burnt out, violet for overwhelmed, amber for down. The colours are set once per `data-mood` in `globals.css`, and the wave shader reads `--accent`.

## Accounts

Accounts use Supabase Auth with an email and password (`/sign-up`, `/sign-in`, and the Account section on Profile). Signed in, journal entries, check-ins, breathing sessions and practice ticks are saved to the account and show up on every device. Creating an account asks for the password twice. Signed in, Profile can change the password (`changePassword` in `src/lib/account.ts`): it asks for the current one, which is checked by signing in again, and that fresh session also satisfies Supabase's "Secure password change" if it's turned on.

- **Preview mode.** Without an account, people are asked to create one the first time they open the app each day, and can skip it. They then get five quotes a day, the quote of the week and the breathing exercise; check-ins, the journal, practices and the recap need an account. Support and credits are never interrupted, and entries already on the device stay readable. The daily limit (`PREVIEW_QUOTES` in `src/lib/preview.ts`) is kept in the browser, so a refresh doesn't reset it but clearing site data does.
- **Local first.** Pages always read the copy in `localStorage`, so they work the same online or offline. Each change is saved there, then queued (`src/lib/sync-queue.ts`) and sent by `src/lib/account.ts`, which also fetches what other devices saved: at sign-in, when the tab is shown again, and when the connection returns. If two devices change the same entry, the last one to sync wins.
- **First sign-in** adds whatever is already on the device to the account. **Signing out** removes the account's data from the device, and asks first if anything hasn't been saved. Data left by one account is never added to another.
- **Privacy.** Row-level security lets each account read and write only its own rows, and signed-out visitors can't reach those tables at all. Entries aren't end-to-end encrypted, so the project's owners could read them in Supabase.
- **Deleting an account** (on Profile) calls `delete_account()`, which can only delete the caller and takes all their rows with it.
- **Supabase setting:** "Confirm email" is off (Authentication → Sign In / Providers → Email), because the built-in email service only reaches the project's own team. For the same reason there's no way to reset a forgotten password yet; both need a custom SMTP service.

The end-to-end tests use a stand-in for the auth and account endpoints (`e2e/fake-accounts.ts`), so they never create real accounts.

## Support

MoodLift isn't professional help. `/support` (linked from the last card on Profile) says so and lists 999 and three Malaysian lines (Befrienders KL, Talian HEAL, Talian Kasih), plus the Find A Helpline directory for anyone elsewhere. The numbers and their sources are in `src/app/support/page.tsx`; recheck them before each release. After a Rough check-in the last screen links there too, and waits to be closed instead of closing itself.

## Week

The Week tab (`/week`) is built around a quote of the week, the same for everyone from Monday to Sunday, changing at midnight Malaysia time. For 14 December 2026 to 14 March 2027 the quotes are hand-picked in `src/lib/weekly-picks.ts`, each with a short, source-checked note on where it comes from. For any other week, `src/lib/weekly-quote.ts` hashes the ISO week (e.g. `2027-W11`) and reads the quote at that position in id order, with no note. Both come with their mood tags and need no new tables; the result is cached for days. Offline it falls back to a bundled quote. You can journal about it or share it (the share sheet, or the clipboard where there isn't one).

Below it:

- **One small thing a day:** seven short practices for the week, one per day, spread across the four moods (`src/lib/practices.ts`). Past days can still be ticked off; later days stay locked until they come.
- **Breathe:** a minute of box breathing (in, hold, out, hold, four seconds each) with a glass orb that grows and shrinks. Under reduced motion the orb stays still and only the words change.
- **Your week so far:** this week's check-ins, journal entries, breathing sessions and practices.

Ticks and breathing sessions are kept in `localStorage`, like the journal and check-ins.

## Quotes

Quotes live in the `quotes` table in Supabase (schema in `supabase/migrations/`). Anyone can read it; nothing can write to it through the public API. The page loads a random batch per visit and keeps a queue topped up in the background, so a tap never waits on the network.

The data set is about 870 quotes from around 300 writers, each 160 characters or shorter and chosen because it helps at least one of the four moods the app covers: anxiety/overthinking, burnout/mental fatigue, overwhelmed/pressure and sadness/feeling down. The source of truth is `data/quotes/quotes.json`, and every entry records where its wording was checked:

- `primary_text`: found word for word in the original work (Wikisource, Project Gutenberg, or the author's own published transcript).
- `reference`: a cited entry in a Wikiquote "Sourced" section. Disputed, misattributed, attributed and "quotes about" sections are never used.

Anything that can't be traced to a source is left out. That includes popular lines that are commonly misattributed.

Mood tags live in `quote_moods`, one row per quote and mood. A quote is tagged with the moods it helps, not the mood it expresses (a hopeful quote is tagged for sadness), and can have several. Every quote starts with tags from the screening pass (`data/quotes/mood-tags.json`), loaded with `reviewed = false`. A reviewer checks them in Supabase, sets `reviewed = true`, and fixes or deletes wrong ones. `load-mood-tags.ts` only adds tags for quotes that have none, so reviewed work is never overwritten.

To tag from an outside tool (a database GUI or a script) instead of the dashboard, use the `quote_tagger` login. It can read quotes and moods and change only `quote_moods`. Connect through the Session pooler as `quote_tagger.<project-ref>`; the project owner sets its password with `alter role quote_tagger with password '...'` and can switch it off with `alter role quote_tagger nologin`. Don't share the admin `postgres` password for this.

### Rebuilding the data set

The pipeline in `scripts/quotes/` runs with plain Node 24:

```bash
node scripts/quotes/harvest-wikiquote.ts   # candidates from authors' pages and theme pages (Worry, Rest, Patience…)
# pick quotes → data/quotes/selection.json (plus data/quotes/manual.json for hand-checked ones)
node scripts/quotes/verify.ts              # checks every pick, writes quotes.json and rejected.json
node scripts/quotes/apply-mood-screen.ts labels.tsv  # drops quotes that help none of the four moods
node scripts/quotes/add-mood-picks.ts picks.tsv      # adds a round picked for anxiety/burnout/overwhelm (then verify)
node --env-file=.env.local scripts/quotes/load.ts            # syncs the table to quotes.json
node --env-file=.env.local scripts/quotes/load-mood-tags.ts  # unreviewed mood tags for untagged quotes
```

`data/quotes/excluded.json` lists quotes dropped after review, each with the reason: doubtful attribution, unsuitable content, too long for the card, or not helpful for any of the four moods. Loading needs a server-only `SUPABASE_SECRET_KEY` in `.env.local`. Never give it a `NEXT_PUBLIC_` prefix.

Wikiquote text is CC BY-SA, so `/credits` (linked from Profile) names the licence and lists every author with links to the pages their quotes were checked against. It's built from `data/quotes/quotes.json` (`src/lib/credits.ts`), so it stays current when the data changes. See `TODO.md` for the roadmap.

## Deploying

Vercel needs `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` set as environment variables. The secret key isn't needed there.

`vercel.json` runs the server code in Tokyo (`hnd1`), next to the Supabase project (`ap-northeast-1`). If the database ever moves, move this with it: from the default US region each quote took about a second.

Every tab is loaded ahead in production, so switching is instant. That only works while each page is static or cached for at least five minutes: an uncached read, or `connection()`, makes its tab wait for the server on every tap. `npm run dev` doesn't load pages ahead, so test this with `npm run build && npm start`.

`vercel.json` schedules a daily request to `/api/keep-awake`, which runs a few small queries. Supabase pauses free projects with too little activity in a week, and the app then falls back to its five bundled quotes. Supabase says a few queries a day is usually enough, but only a paid plan guarantees it.
