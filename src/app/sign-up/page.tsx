import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import AuthForm from "@/components/AuthForm";
import SiteHeader from "@/components/SiteHeader";
import info from "../info-page.module.css";
import styles from "../scrolling-page.module.css";

export const metadata: Metadata = {
  title: "Create account · MoodLift",
};

export default function SignUpPage() {
  return (
    <div className={styles.page}>
      <SiteHeader />

      <main className={styles.main}>
        <div className={styles.intro}>
          <Link href="/profile" className={info.back}>
            <ArrowLeft className={info.backIcon} size={18} strokeWidth={2} aria-hidden="true" />
            Profile
          </Link>
          <h1 className={styles.title}>Create account</h1>
          <p className={styles.subtitle}>Keep your journal and check-ins with you on any device.</p>
        </div>
        <AuthForm mode="sign-up" />
      </main>
    </div>
  );
}
