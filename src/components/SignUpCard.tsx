import { useId, type ReactNode } from "react";
import AccountLinks from "./AccountLinks";
import styles from "./AccountCard.module.css";
import card from "./ProfileView.module.css";

/** Stands where a feature would be for people without an account. */
export default function SignUpCard({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className={card.card} aria-labelledby={id} data-testid="sign-up-card">
      <h2 id={id} className={styles.title}>
        {title}
      </h2>
      <p className={card.support}>{children}</p>
      <AccountLinks />
    </section>
  );
}
