import Link from "next/link";
import styles from "./AccountCard.module.css";
import card from "./ProfileView.module.css";

export default function AccountLinks() {
  return (
    <div className={styles.actions}>
      <Link href="/sign-up" className={`${card.update} ${styles.primary}`}>
        Create account
      </Link>
      <Link href="/sign-in" className={card.textLink}>
        Sign in
      </Link>
    </div>
  );
}
