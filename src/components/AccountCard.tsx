"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { deleteAccount, signOut, useAccount, useHasUnsavedChanges } from "@/lib/account";
import AccountLinks from "./AccountLinks";
import styles from "./AccountCard.module.css";
import card from "./ProfileView.module.css";

type Mode = "view" | "signing-out" | "confirm-sign-out" | "confirm-delete" | "deleting";

/** Profile's account section: sign in, or who's signed in and how to leave. */
export default function AccountCard() {
  const { status, email, saveFailed } = useAccount();
  const unsaved = useHasUnsavedChanges();
  const [mode, setMode] = useState<Mode>("view");
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const wasIn = useRef(false);

  // A half-open "Delete?" shouldn't still be waiting when the page is shown again.
  useLayoutEffect(
    () => () => {
      setMode((m) => (m === "confirm-delete" || m === "confirm-sign-out" ? "view" : m));
      setError(null);
    },
    [],
  );

  // Signing out removes the focused button, so land on the heading.
  useEffect(() => {
    if (status === "out" && wasIn.current) heading.current?.focus();
    wasIn.current = status === "in";
  }, [status]);

  const leave = async (force: boolean) => {
    setError(null);
    setMode("signing-out");
    setMode((await signOut(force)) === "unsaved" ? "confirm-sign-out" : "view");
  };

  const remove = async () => {
    setError(null);
    setMode("deleting");
    const deleted = await deleteAccount();
    setMode("view");
    if (!deleted) setError("Your account wasn’t deleted. Check your internet and try again.");
  };

  const busy = mode === "signing-out" || mode === "deleting";

  return (
    <section className={card.card} aria-labelledby="account-heading" data-testid="account" data-status={status}>
      <h2 id="account-heading" ref={heading} tabIndex={-1} className={`${card.cardHeading} ${styles.heading}`}>
        Account
      </h2>

      {status === "out" && (
        <>
          <p className={card.support}>
            With an account you can read as many quotes as you like, check in with your mood and keep a private journal,
            on any device you sign in to.
          </p>
          <AccountLinks />
        </>
      )}

      {status === "in" && (
        <>
          <div className={styles.who}>
            <p className={styles.email} data-testid="account-email">
              {email}
            </p>
            <p className={styles.saved} data-testid="account-saved">
              {!unsaved
                ? "Everything is saved to your account."
                : saveFailed
                  ? "Some changes are only on this device. They’ll be saved when you’re back online."
                  : "Saving…"}
            </p>
          </div>

          {mode === "confirm-sign-out" ? (
            <div role="group" aria-labelledby="confirm-sign-out" className={styles.confirm}>
              <p id="confirm-sign-out" className={card.support}>
                Some changes aren’t saved to your account yet. If you sign out now, you’ll lose them.
              </p>
              <div className={styles.actions}>
                <button type="button" autoFocus className={styles.button} onClick={() => setMode("view")}>
                  Stay signed in
                </button>
                <button type="button" className={styles.danger} onClick={() => leave(true)}>
                  Sign out anyway
                </button>
              </div>
            </div>
          ) : mode === "confirm-delete" ? (
            <div role="group" aria-labelledby="confirm-delete" className={styles.confirm}>
              <p id="confirm-delete" className={card.support}>
                Delete your account, with every journal entry and check-in in it? You can’t undo this.
              </p>
              <div className={styles.actions}>
                <button type="button" autoFocus className={styles.button} onClick={() => setMode("view")}>
                  Keep account
                </button>
                <button type="button" className={styles.danger} onClick={remove}>
                  Delete account
                </button>
              </div>
            </div>
          ) : (
            <div className={styles.actions}>
              <button type="button" className={styles.button} aria-disabled={busy} onClick={() => !busy && leave(false)}>
                {mode === "signing-out" ? "Signing out…" : "Sign out"}
              </button>
              <button
                type="button"
                className={styles.quiet}
                aria-disabled={busy}
                onClick={() => {
                  if (busy) return;
                  setError(null);
                  setMode("confirm-delete");
                }}
              >
                {mode === "deleting" ? "Deleting…" : "Delete account"}
              </button>
            </div>
          )}
        </>
      )}

      <p role="alert" className={styles.error}>
        {error}
      </p>
    </section>
  );
}
