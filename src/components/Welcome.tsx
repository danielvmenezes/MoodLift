"use client";

import { usePathname } from "next/navigation";
import { usePreview } from "@/lib/account";
import { skipWelcome, useWelcomeSkipped } from "@/lib/preview";
import AccountPrompt from "./AccountPrompt";

/** Where asking would be in the way: the forms themselves, help and credits. */
const QUIET = ["/sign-up", "/sign-in", "/support", "/credits"];

/** Asks people without an account to create one, the first time they open the app each day. */
export default function Welcome() {
  const pathname = usePathname();
  const preview = usePreview();
  const skipped = useWelcomeSkipped();
  if (!preview || skipped || QUIET.includes(pathname)) return null;
  return <AccountPrompt reason="welcome" onClose={skipWelcome} />;
}
