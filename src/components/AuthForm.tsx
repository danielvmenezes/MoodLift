"use client";

import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { MIN_PASSWORD, hasDeviceData, prepareSignIn, signIn, signUp, useAccount } from "@/lib/account";
import styles from "./AuthForm.module.css";
import card from "./ProfileView.module.css";

const noSubscribe = () => () => {};

/** The sign-in and sign-up form. Both end on the quotes. */
export default function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const { status, email: signedInAs } = useAccount();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
        setBusy(true);
        setError(null);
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

      <div className={styles.field}>
        <label htmlFor={`${mode}-password`} className={styles.label}>
          Password
        </label>
        <div className={styles.password}>
          <input
            id={`${mode}-password`}
            className={styles.input}
            type={visible ? "text" : "password"}
            autoComplete={creating ? "new-password" : "current-password"}
            autoCapitalize="none"
            spellCheck={false}
            required
            minLength={creating ? MIN_PASSWORD : undefined}
            aria-describedby={creating ? "password-hint" : undefined}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <button
            type="button"
            className={styles.reveal}
            aria-label="Show password"
            aria-pressed={visible}
            onClick={() => setVisible(!visible)}
          >
            {visible ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
          </button>
        </div>
        {creating && (
          <p id="password-hint" className={styles.hint}>
            At least {MIN_PASSWORD} characters. Passwords can’t be reset yet, so keep it somewhere safe.
          </p>
        )}
      </div>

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
