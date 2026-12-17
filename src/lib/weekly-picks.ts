export type WeeklyPick = {
  /** The quote's slug in `quotes`; its wording and moods come from there. */
  slug: string;
  /** Where the quote comes from, in a sentence or two. */
  note: string;
};

/**
 * Hand-picked quotes of the week, by ISO week. Weeks not listed here get an
 * automatic pick with no note. Every note was checked against the source above it.
 */
export const WEEKLY_PICKS: Record<string, WeeklyPick> = {
  // 14 Dec 2026. en.wikipedia.org/wiki/Journal_of_a_Novel
  "2026-W51": {
    slug: "john-steinbeck-and-now-that-you-don-t",
    note: "Steinbeck warmed up for each day’s writing on this novel with a letter to his editor. He wrote the letters on the left pages of a notebook and the story on the right.",
  },
  // 21 Dec. en.wikipedia.org/wiki/Poems_by_Currer,_Ellis,_and_Acton_Bell
  "2026-W52": {
    slug: "charlotte-bronte-life-believe-is-not-a",
    note: "This poem appeared in the Brontë sisters’ first book, published under made-up names in 1846. Charlotte wrote that it sold two copies in its first year. Jane Eyre came out the year after.",
  },
  // 28 Dec, New Year. gutenberg.org/ebooks/69258
  "2026-W53": {
    slug: "ralph-waldo-emerson-write-it-on-your-heart",
    note: "Emerson borrowed this essay’s title from an ancient Greek poem by Hesiod, which told farmers when to sow and when to reap.",
  },
  // 4 Jan 2027. en.wikipedia.org/wiki/Abigail_May_Alcott_Nieriker
  "2027-W01": {
    slug: "louisa-may-alcott-i-m-not-afraid-of",
    note: "Amy, the youngest March sister, says this. Alcott based her on her own youngest sister, May, who became a painter and showed her work at the Paris Salon.",
  },
  // 11 Jan. rpo.library.utoronto.ca/content/ode-west-wind (Shelley's own note)
  "2027-W02": {
    slug: "percy-bysshe-shelley-be-through-my-lips-to",
    note: "Shelley wrote most of this poem in a wood by the river Arno, near Florence, on a day when the wind was gathering the autumn rain. The storm broke at sunset.",
  },
  // 18 Jan. en.wikipedia.org/wiki/When_I_Consider_How_My_Light_Is_Spent
  "2027-W03": {
    slug: "john-milton-they-also-serve-who-only",
    note: "This is the last line of a sonnet Milton is thought to have written after losing his sight. He went on to publish Paradise Lost in 1667.",
  },
  // 25 Jan. en.wikipedia.org/wiki/Emily_Dickinson
  "2027-W04": {
    slug: "emily-dickinson-hope-is-the-thing-with",
    note: "Dickinson wrote nearly 1,800 poems, but only about ten were published while she was alive. This one first appeared in 1891, five years after her death.",
  },
  // 1 Feb. en.wikisource.org/wiki/North_of_Boston/A_Servant_to_Servants
  "2027-W05": {
    slug: "robert-frost-the-best-way-out-is",
    note: "In the poem, a worn-out farm wife is repeating her husband’s advice. She agrees, but only because she “can see no way out but through”.",
  },
  // 8 Feb, Valentine's week. rpo.library.utoronto.ca/content/arrow-and-song (Longfellow's diary)
  "2027-W06": {
    slug: "henry-wadsworth-longfellow-and-the-song-from-beginning",
    note: "Longfellow wrote this before church one morning in 1845, standing with his back to the fire. He noted that it reached the paper “with arrow’s speed”.",
  },
  // 15 Feb. en.wikipedia.org/wiki/Meditations
  "2027-W07": {
    slug: "marcus-aurelius-today-i-escaped-from-anxiety",
    note: "Marcus Aurelius was a Roman emperor, and these were private notes to himself, some of them written on military campaign. He probably never meant anyone to read them.",
  },
  // 22 Feb. johnkeats.uvic.ca/1816-12-30.html
  "2027-W08": {
    slug: "john-keats-the-poetry-of-earth-is",
    note: "Keats wrote the sonnet this opens in a friendly contest. He and Leigh Hunt gave themselves 15 minutes to write about a grasshopper and a cricket.",
  },
  // 1 Mar. en.wikipedia.org/wiki/Leaves_of_Grass
  "2027-W09": {
    slug: "walt-whitman-i-loafe-and-invite-my",
    note: "Whitman paid for the first edition of Leaves of Grass himself in 1855, and set much of the type too. It had twelve poems. By the last edition there were over 400.",
  },
  // 8 Mar, International Women's Day. en.wikipedia.org/wiki/Scenes_of_Clerical_Life
  "2027-W10": {
    slug: "george-eliot-the-blessed-work-of-helping",
    note: "George Eliot was the pen name of Mary Ann Evans. This comes from her first published fiction, and the first book to carry that name.",
  },
};
