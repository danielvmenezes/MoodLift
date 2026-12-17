import type { Metadata } from "next";
import { ArrowLeft, ChevronDown } from "lucide-react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import { authorsByLetter, quoteCount } from "@/lib/credits";
import layout from "../scrolling-page.module.css";
import info from "../info-page.module.css";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Credits · MoodLift",
  description: "Where MoodLift’s quotes come from, who wrote them and how they’re licensed.",
};

const ISSUES = "https://github.com/danielvmenezes/MoodLift/issues";

export default function CreditsPage() {
  return (
    <div className={layout.page}>
      <SiteHeader />

      <main className={layout.main}>
        <div className={layout.intro}>
          <Link href="/profile" className={info.back}>
            <ArrowLeft className={info.backIcon} size={18} strokeWidth={2} aria-hidden="true" />
            Profile
          </Link>
          <h1 className={layout.title}>Credits</h1>
          <p className={layout.subtitle}>Where the quotes come from, and who to thank for them.</p>
        </div>

        <section className={info.card} aria-labelledby="quotes-heading">
          <h2 id="quotes-heading" className={info.heading}>
            The quotes
          </h2>
          <p>
            MoodLift has {quoteCount.toLocaleString("en-GB")} quotes. Nearly all come from cited entries on{" "}
            <a href="https://en.wikiquote.org/">Wikiquote</a>, collected and checked by its contributors. A few were
            checked against the original text on Wikisource, Project Gutenberg or TED.
          </p>
          <p>
            Wikiquote’s text is shared under the{" "}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="license">
              Creative Commons Attribution-ShareAlike 4.0 licence
            </a>
            . We chose which entries to include, tidied some punctuation and sorted them by mood. You can reuse that
            material under the same licence.
          </p>
        </section>

        <section className={info.card} aria-labelledby="rights-heading">
          <h2 id="rights-heading" className={info.heading}>
            Copyright
          </h2>
          <p>
            Some quotes are from books, talks and translations that are still in copyright. They’re shown as short
            quotations with their author named, and the rights stay with their owners. The licence above doesn’t cover
            them.
          </p>
          <p>
            If a quote is wrong, or it’s yours and you’d like it removed,{" "}
            <a href={ISSUES}>let us know on GitHub</a>.
          </p>
        </section>

        <section className={info.card} aria-labelledby="built-heading">
          <h2 id="built-heading" className={info.heading}>
            Type, icons and spacing
          </h2>
          <p>
            <a href="https://rsms.me/inter/">Inter</a> and <a href="https://github.com/cyrealtype/Lora-Cyrillic">Lora</a>{" "}
            (SIL Open Font License), <a href="https://lucide.dev/">Lucide</a> icons (ISC) and the spacing scale from{" "}
            <a href="https://github.com/Chainlift/liftkit">LiftKit</a> (Apache 2.0).
          </p>
        </section>

        <section className={info.card} aria-labelledby="authors-heading" data-testid="credits-authors">
          <h2 id="authors-heading" className={info.heading}>
            Authors and sources
          </h2>
          <p>Listed by first name, with the pages their quotes were checked against.</p>
          {/* Grouped and closed, because the whole list is dozens of screens long. */}
          <div className={styles.letters}>
            {authorsByLetter().map(({ letter, authors }) => (
              <details key={letter} className={styles.letter}>
                <summary className={styles.summary}>
                  <span>{letter}</span>
                  <span className={styles.count}>
                    {authors.length} {authors.length === 1 ? "author" : "authors"}
                  </span>
                  <ChevronDown className={styles.chevron} size={18} strokeWidth={2} aria-hidden="true" />
                </summary>
                <ul className={styles.authors}>
                  {authors.map(({ author, translators, sources }) => (
                    <li key={author} className={styles.author}>
                      <span className={styles.name}>{author}</span>
                      {translators.length > 0 && (
                        <span className={styles.translators}>Translated by {translators.join(", ")}</span>
                      )}
                      {sources.map(({ url, label }) => (
                        <a key={url} href={url} className={styles.source}>
                          {label}
                        </a>
                      ))}
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
