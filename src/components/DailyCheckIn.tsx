"use client";

import { useState } from "react";
import { useAccount, usePreview } from "@/lib/account";
import { markPrompted, useDailyPromptDue } from "@/lib/checkins";
import CheckIn from "./CheckIn";

/** Opens the check-in the first time the app is opened each day, for people with an account. */
export default function DailyCheckIn() {
  // Wait for the account first: they may have checked in on another device.
  const { settled } = useAccount();
  const preview = usePreview();
  const due = useDailyPromptDue() && settled && preview === false;
  // Latched once due, so it stays open through the "thanks" moment even
  // though saving the check-in means it's no longer due.
  const [open, setOpen] = useState(false);
  if (due && !open) setOpen(true);

  if (!open) return null;
  return (
    <CheckIn
      mode="daily"
      onClose={() => {
        markPrompted();
        setOpen(false);
      }}
    />
  );
}
