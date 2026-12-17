import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import AuthForm from "@/components/AuthForm";
import SiteHeader from "@/components/SiteHeader";
import info from "../info-page.module.css";
import styles from "../scrolling-page.module.css";

export const metadata: Metadata = {
  title: "Sign in · MoodLift",
};

export default function SignInPage() {
  return (
    <div className={styles.page}>
      <SiteHeader />

      <main className={styles.main}>
        <div className={styles.intro}>
          <Link href="/profile" className={info.back}>
            <ArrowLeft className={info.backIcon} size={18} strokeWidth={2} aria-hidden="true" />
            Profile
          </Link>
          <h1 className={styles.title}>Sign in</h1>
          <p className={styles.subtitle}>Pick up your journal and check-ins where you left them.</p>
        </div>
        <AuthForm mode="sign-in" />
      </main>
    </div>
  );
}
