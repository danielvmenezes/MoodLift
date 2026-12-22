"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { MIN_PASSWORD, hasDeviceData, prepareSignIn, signIn, signUp, useAccount } from "@/lib/account";
import styles from "./AuthForm.module.css";
import PasswordField from "./PasswordField";
import card from "./ProfileView.module.css";

const noSubscribe = () => () => {};

/** The sign-in and sign-up form. Both end on the quotes. */
export default function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const { status, email: signedInAs } = useAccount();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const confirmRef = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bringsData = useSyncExternalStore(noSubscribe, hasDeviceData, () => false);
  const creating = mode === "sign-up";

  useEffect(prepareSignIn, []);

  // The page is kept alive after leaving it; the password shouldn't be.
  useLayoutEffect(
    () => () => {
      setPassword("");
      setConfirm("");
      setVisible(false);
      setError(null);
    },
    [],
  );

  // `busy` keeps the form up in the moment between signing in and leaving.
  if (status === "in" && !busy) {
    return (
      <section className={card.card} data-testid="auth-signed-in">
        <p className={card.support}>You’re signed in as {signedInAs}.</p>
        <Link href="/profile" className={card.textLink}>
          Go to Profile
        </Link>
      </section>
    );
  }

  return (
    <form
      className={card.card}
      data-testid="auth-form"
      data-ready={status !== "loading"}
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        setError(null);
        if (creating && confirm !== password) {
          setError("The passwords don’t match.");
          confirmRef.current?.focus();
          return;
        }
        setBusy(true);
        const problem = await (creating ? signUp : signIn)(email.trim(), password);
        if (problem) setError(problem);
        else router.push("/");
        setBusy(false);
      }}
    >
      <div className={styles.field}>
        <label htmlFor={`${mode}-email`} className={styles.label}>
          Email
        </label>
        <input
          id={`${mode}-email`}
          className={styles.input}
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </div>

      <PasswordField
        id={`${mode}-password`}
        label="Password"
        value={password}
        onChange={setPassword}
        autoComplete={creating ? "new-password" : "current-password"}
        visible={visible}
        onReveal={() => setVisible(!visible)}
        minLength={creating ? MIN_PASSWORD : undefined}
      />

      {creating && (
        <PasswordField
          id="sign-up-confirm"
          label="Confirm password"
          value={confirm}
          onChange={setConfirm}
          autoComplete="new-password"
          visible={visible}
          inputRef={confirmRef}
        />
      )}

      <p role="alert" className={styles.error} data-testid="auth-error">
        {error}
      </p>

      <button type="submit" className={`${card.update} ${styles.submit}`} aria-disabled={busy}>
        {creating ? (busy ? "Creating account…" : "Create account") : busy ? "Signing in…" : "Sign in"}
      </button>

      {bringsData && (
        <p className={styles.hint} data-testid="auth-brings-data">
          The journal entries and check-ins on this device will be added to your account.
        </p>
      )}
      {creating && (
        <p className={styles.hint}>
          Other people using MoodLift can’t see your entries. They aren’t end-to-end encrypted, so whoever runs the
          MoodLift database could read them.
        </p>
      )}

      <p className={styles.switch}>
        {creating ? "Already have an account?" : "New to MoodLift?"}{" "}
        <Link href={creating ? "/sign-in" : "/sign-up"} className={card.textLink}>
          {creating ? "Sign in" : "Create account"}
        </Link>
      </p>
    </form>
  );
}
