"use client";

import { NotebookPen, Quote, Sparkles, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef } from "react";
import { PREVIEW_QUOTES } from "@/lib/preview";
import { coverBackground } from "@/lib/still";
import styles from "./AccountPrompt.module.css";
import screen from "./CheckIn.module.css";

type Reason = "welcome" | "limit" | "journal";

const COPY: Record<Reason, { icon: LucideIcon; title: string; text: string; skip: string; note?: string }> = {
  welcome: {
    icon: Sparkles,
    title: "Welcome to MoodLift",
    text: "Create an account to get quotes that match your mood, check in each day and keep a private journal.",
    skip: "Skip for now",
    note: `Without an account you can read ${PREVIEW_QUOTES} quotes a day, see the quote of the week and use the breathing exercise.`,
  },
  limit: {
    icon: Quote,
    title: `You’ve read today’s ${PREVIEW_QUOTES} quotes`,
    text: `Create an account to keep reading, or come back tomorrow for ${PREVIEW_QUOTES} more.`,
    skip: "Not now",
  },
  journal: {
    icon: NotebookPen,
    title: "Write about this quote",
    text: "Create an account to keep a private journal of the quotes that stay with you.",
    skip: "Not now",
  },
};

/**
 * A full-screen invitation to create an account, which can always be skipped.
 * Render it only while it should be open.
 */
export default function AccountPrompt({ reason, onClose }: { reason: Reason; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const { icon: Icon, title, text, skip, note } = COPY[reason];

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  // It covers the whole screen, so the wave behind it can rest.
  useLayoutEffect(() => coverBackground(), []);

  useEffect(() => headingRef.current?.focus(), []);

  return (
    <dialog
      ref={ref}
      className={screen.dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      data-testid="account-prompt"
      data-reason={reason}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className={`${screen.frame} ${styles.frame}`}>
        <div className={styles.message}>
          <span className={styles.icon}>
            <Icon size={40} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
          </span>
          <h2 id={`${id}-title`} ref={headingRef} tabIndex={-1} className={screen.heading}>
            {title}
          </h2>
          <p id={`${id}-text`} className={screen.support}>
            {text}
          </p>
        </div>

        <div className={styles.actions}>
          <Link href="/sign-up" className={`${screen.continue} ${styles.primary}`}>
            Create account
          </Link>
          <Link href="/sign-in" className={styles.secondary}>
            Sign in
          </Link>
          <button type="button" className={screen.skip} data-testid="account-prompt-skip" onClick={onClose}>
            {skip}
          </button>
          {note && <p className={styles.note}>{note}</p>}
          {/* Running out of quotes shouldn't be the end of the road on a bad day. */}
          {reason === "limit" && (
            <p className={styles.note}>
              Having a hard time? <Link href="/support">Talk to someone</Link>
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}
