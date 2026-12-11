import type { JournalQuote } from "@/lib/journal";
import { quoted } from "@/lib/quote-marks";
import styles from "./QuoteExcerpt.module.css";

/** The quote an entry is about, set smaller than on the quote card. */
export default function QuoteExcerpt({ quote, testId }: { quote: JournalQuote; testId?: string }) {
  return (
    <figure className={styles.quote} data-testid={testId}>
      <blockquote className={styles.text}>
        {quoted(quote.text, quote.form)}
      </blockquote>
      <figcaption className={styles.credit}>
        {quote.author}
        {quote.work && <span className={styles.work}>, {quote.work}</span>}
      </figcaption>
    </figure>
  );
}
