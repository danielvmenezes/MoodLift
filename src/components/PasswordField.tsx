"use client";

import { Eye, EyeOff } from "lucide-react";
import type { Ref } from "react";
import styles from "./AuthForm.module.css";

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  /** Shared by the form's password fields, so one button shows them all. */
  visible: boolean;
  /** Puts the show button on this field. */
  onReveal?: () => void;
  minLength?: number;
  inputRef?: Ref<HTMLInputElement>;
  autoFocus?: boolean;
};

/** A password input, with the button that shows what's typed if `onReveal` is given. */
export default function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  visible,
  onReveal,
  minLength,
  inputRef,
  autoFocus,
}: Props) {
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <div className={onReveal ? styles.password : undefined}>
        <input
          ref={inputRef}
          id={id}
          autoFocus={autoFocus}
          className={styles.input}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          required
          minLength={minLength}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        {onReveal && (
          <button type="button" className={styles.reveal} aria-label="Show password" aria-pressed={visible} onClick={onReveal}>
            {visible ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
          </button>
        )}
      </div>
    </div>
  );
}
