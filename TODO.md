# MoodLift — TODO

Development roadmap for the MoodLift web app. Status as of 17 Dec 2026.

**Stack:** Next.js (App Router, TypeScript), Supabase (database + auth), Vercel (hosting), Figma (UI).

**Timeline:** prototype weeks 4–6 · mood expression & content weeks 7–8 · usability weeks 9–10 · reviews & beta test week 11 · final report weeks 12–13.

---

## Done

- Quote page: fitted quote card, new quote, unlimited undo, no page scroll, responsive at 320px–1440px, Playwright e2e tests
- 1,218 verified quotes in Supabase, screened and tagged by the four moods (bundled quotes as offline fallback)
- Bottom nav wired to Profile / Quotes / Week / Journal
- Daily mood check-in and Profile page (today's mood, last 7 days)
- Quotes matched to today's mood
- Credits page: Wikiquote licence, copyright note, every author and source
- Deployed to Vercel (moodlift-app.vercel.app)
- Journal: private entries about a quote
- Week page: quote of the week, box breathing, one small practice a day, weekly recap
- Interface review: contrast, focus, keyboard and screen-reader fixes, background pause switch, design tokens, right-to-left support

## Milestone 1 — MVP

- [ ] Interface changes to match the selected mood
- [ ] "Not professional help" notice with a pointer to professional / crisis resources

## Milestone 2 — Accounts & curation

- [ ] Supabase Auth
- [ ] Move local data to the database once signed in: journal entries, check-ins, breathing sessions, practice ticks
  - [ ] Row-level security so each user reads only their own rows
  - [ ] Import existing localStorage data on first sign-in
- [ ] Review the mood tags in `quote_moods` (friend): set `reviewed = true`, fix or delete wrong ones
- [ ] Classify by mood with an open-source sentiment model or a lightweight LLM (advisor suggested Jiffy AI) rather than a large LLM
- [ ] Mental health collaborator reviews quotes for relevance and appropriateness
- [ ] Quote of the week: dev-curated pick (instead of by date), with a fun fact about its origin
- [ ] Favourite button and a personal saved-quotes area
- [ ] Community / metrics page (e.g. most-favourited quotes this week)
- [ ] Optional toggle to share a journal entry to the community page

## Milestone 3 — UI polish

- [ ] Per-mood colour palettes chosen with colour theory to lift each mood
- [ ] Light / dark mode
- [ ] Review the UI against wellness-app conventions for users in low moods
- [ ] Usability fixes from beta testing

## Beta test (week 11)

- [ ] Stable build on Vercel for at least 8 target users
- [ ] Keep the Supabase project awake: the free tier pauses it when unused, and the app drops to six bundled quotes
- [ ] Link to the feedback form from the app
- [ ] Target: average usability and emotional-helpfulness score ≥ 7/10

---

## Needs decision

- **Mood picker style.** The pitch describes a colourful, Kahoot-style picker, but the UI direction and advisor favour a darker, comforting look. Agree on how bright the picker and per-mood palettes should be.
- **Quote rights.** Copyrighted authors (e.g. Steinbeck, Oliver, Lamott) are fine in small numbers, but 927 of the 1,218 quotes are marked `copyrighted` (a cautious label: every translation counts, even of ancient authors). A set this size needs a sourcing and attribution policy, especially if quotes come from public APIs.

## Constraints

- Supportive wellness tool only: no medical advice or diagnosis.
- Web app only, no native app; needs an internet connection.
- Free tiers of Supabase and Vercel. The advisor expects this to handle the project's scale comfortably (~10 concurrent users).
- Four moods: anxiety/overthinking, burnout/mental fatigue, overwhelmed/pressure, sadness/feeling down. Quotes are tagged by the mood they help.
