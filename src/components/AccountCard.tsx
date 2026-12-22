"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { MIN_PASSWORD, changePassword, deleteAccount, signOut, useAccount, useHasUnsavedChanges } from "@/lib/account";
import AccountLinks from "./AccountLinks";
import styles from "./AccountCard.module.css";
import PasswordField from "./PasswordField";
import card from "./ProfileView.module.css";

type Mode =
  | "view"
  | "signing-out"
  | "confirm-sign-out"
  | "confirm-delete"
  | "deleting"
  | "change-password"
  | "changing-password";

const NO_PASSWORDS = { current: "", next: "", confirm: "" };

/** Profile's account section: sign in, or who's signed in and how to leave. */
export default function AccountCard() {
  const { status, email, saveFailed } = useAccount();
  const unsaved = useHasUnsavedChanges();
  const [mode, setMode] = useState<Mode>("view");
  const [error, setError] = useState<string | null>(null);
  const [passwords, setPasswords] = useState(NO_PASSWORDS);
  const [visible, setVisible] = useState(false);
  const [changed, setChanged] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const changeButton = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const refocus = useRef(false);
  const wasIn = useRef(false);

  // A half-open "Delete?" or password form shouldn't still be waiting when the
  // page is shown again, and passwords shouldn't stay in memory.
  useLayoutEffect(
    () => () => {
      setMode((m) => (m === "confirm-delete" || m === "confirm-sign-out" || m === "change-password" ? "view" : m));
      setError(null);
      setPasswords(NO_PASSWORDS);
      setVisible(false);
      setChanged(false);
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

  const closePasswordForm = () => {
    setPasswords(NO_PASSWORDS);
    setVisible(false);
    setMode("view");
    // The form held focus; give it back to the button that opened it.
    refocus.current = true;
  };

  useEffect(() => {
    if (mode !== "view" || !refocus.current) return;
    refocus.current = false;
    changeButton.current?.focus();
  }, [mode]);

  const savePassword = async () => {
    if (mode === "changing-password") return;
    setError(null);
    if (passwords.next !== passwords.confirm) {
      setError("The new passwords don’t match.");
      confirmRef.current?.focus();
      return;
    }
    setMode("changing-password");
    const problem = await changePassword(passwords.current, passwords.next);
    if (problem) {
      setError(problem);
      setMode("change-password");
      return;
    }
    setChanged(true);
    closePasswordForm();
  };

  const set = (field: keyof typeof NO_PASSWORDS) => (value: string) => setPasswords((p) => ({ ...p, [field]: value }));
  const busy = mode === "signing-out" || mode === "deleting";
  const passwordForm = status === "in" && (mode === "change-password" || mode === "changing-password");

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

          {passwordForm ? (
            <form
              className={styles.confirm}
              aria-labelledby="change-password-heading"
              data-testid="change-password"
              onSubmit={(event) => {
                event.preventDefault();
                void savePassword();
              }}
            >
              <h3 id="change-password-heading" className={styles.subheading}>
                Change password
              </h3>
              <PasswordField
                id="current-password"
                label="Current password"
                value={passwords.current}
                onChange={set("current")}
                autoComplete="current-password"
                visible={visible}
                onReveal={() => setVisible(!visible)}
                autoFocus
              />
              <PasswordField
                id="new-password"
                label="New password"
                value={passwords.next}
                onChange={set("next")}
                autoComplete="new-password"
                visible={visible}
                minLength={MIN_PASSWORD}
              />
              <PasswordField
                id="confirm-new-password"
                label="Confirm new password"
                value={passwords.confirm}
                onChange={set("confirm")}
                autoComplete="new-password"
                visible={visible}
                inputRef={confirmRef}
              />
              <p role="alert" className={styles.error} data-testid="account-error">
                {error}
              </p>
              <div className={styles.actions}>
                <button type="submit" className={styles.button} aria-disabled={mode === "changing-password"}>
                  {mode === "changing-password" ? "Saving…" : "Save password"}
                </button>
                <button
                  type="button"
                  className={styles.cancel}
                  onClick={() => {
                    setError(null);
                    closePasswordForm();
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : mode === "confirm-sign-out" ? (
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
                ref={changeButton}
                className={styles.button}
                aria-disabled={busy}
                onClick={() => {
                  if (busy) return;
                  setError(null);
                  setChanged(false);
                  setMode("change-password");
                }}
              >
                Change password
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

      {/* The password form shows its own, next to its fields. */}
      {!passwordForm && (
        <p role="alert" className={styles.error} data-testid="account-error">
          {error}
        </p>
      )}
      <p role="status" className={styles.done} data-testid="password-changed">
        {changed ? "Your password has been changed." : null}
      </p>
    </section>
  );
}
