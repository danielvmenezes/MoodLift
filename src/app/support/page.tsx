import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import layout from "../scrolling-page.module.css";
import styles from "../info-page.module.css";

export const metadata: Metadata = {
  title: "Get support · MoodLift",
  description: "MoodLift isn’t professional help. Here’s how to find someone to talk to.",
};

// Checked 17 December 2026 against befrienders.org.my, malaysia.gov.my and, for
// HEAL's hours, 2026 news reports quoting the Health Ministry, which plans to
// extend them. Recheck these before each release.
const LINES = [
  {
    name: "Befrienders KL",
    number: "03-7627 2929",
    tel: "+60376272929",
    hours: "24 hours",
    about: "Free, confidential emotional support if you’re lonely, distressed or having suicidal thoughts.",
  },
  {
    name: "Talian HEAL",
    number: "15555",
    tel: "15555",
    hours: "8am to midnight, every day",
    about: "Health Ministry counsellors, for mental health and emotional support.",
  },
  {
    name: "Talian Kasih",
    number: "15999",
    tel: "15999",
    hours: "24 hours",
    about: "Free government line for abuse, family and welfare problems.",
  },
];

export default function SupportPage() {
  return (
    <div className={layout.page}>
      <SiteHeader />

      <main className={layout.main}>
        <div className={layout.intro}>
          <Link href="/profile" className={styles.back}>
            <ArrowLeft className={styles.backIcon} size={18} strokeWidth={2} aria-hidden="true" />
            Profile
          </Link>
          <h1 className={layout.title}>Get support</h1>
          <p className={layout.subtitle}>You don’t have to handle a hard time on your own.</p>
        </div>

        <section className={styles.card} aria-labelledby="urgent-heading">
          <h2 id="urgent-heading" className={styles.heading}>
            If you’re in danger now
          </h2>
          <p>
            If you might hurt yourself, or you’re not safe, call <a href="tel:999">999</a> or go to the nearest hospital
            emergency department.
          </p>
        </section>

        <section className={styles.card} aria-labelledby="talk-heading" data-testid="support-lines">
          <h2 id="talk-heading" className={styles.heading}>
            Talk to someone in Malaysia
          </h2>
          <ul className={styles.lines}>
            {LINES.map(({ name, number, tel, hours, about }) => (
              <li key={tel} className={styles.line}>
                <span className={styles.lineName}>{name}</span>
                <a href={`tel:${tel}`} className={styles.lineNumber} aria-label={`Call ${name} on ${number}`}>
                  {number}
                </a>
                <span className={styles.lineAbout}>
                  {hours}. {about}
                </span>
              </li>
            ))}
          </ul>
          <p>
            Somewhere else? <a href="https://findahelpline.com/">Find A Helpline</a> lists support lines by country.
          </p>
          <p>If low moods are lasting or getting in the way of daily life, a doctor or counsellor can help.</p>
        </section>

        <section className={styles.card} aria-labelledby="about-heading">
          <h2 id="about-heading" className={styles.heading}>
            What MoodLift is for
          </h2>
          <p>
            MoodLift offers quotes, a journal and small habits for everyday ups and downs. It isn’t professional help:
            it can’t diagnose or treat anything, and nobody monitors your check-ins or journal.
          </p>
        </section>
      </main>
    </div>
  );
}
