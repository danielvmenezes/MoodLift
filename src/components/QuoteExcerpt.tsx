import type { JournalQuote } from "@/lib/journal";
import styles from "./QuoteExcerpt.module.css";

/** The quote an entry is about, set smaller than on the quote card. */
export default function QuoteExcerpt({ quote, testId }: { quote: JournalQuote; testId?: string }) {
  const verse = quote.form === "verse";
  return (
    <figure className={styles.quote} data-testid={testId}>
      <blockquote className={verse ? `${styles.text} ${styles.verse}` : styles.text}>
        {verse ? quote.text : `“${quote.text}”`}
      </blockquote>
      <figcaption className={styles.credit}>
        {quote.author}
        {quote.work && <span className={styles.work}>, {quote.work}</span>}
      </figcaption>
    </figure>
  );
}
