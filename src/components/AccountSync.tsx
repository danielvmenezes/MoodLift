"use client";

import { useEffect } from "react";
import { startAccount } from "@/lib/account";

/** Picks up the saved session on every page. Renders nothing. */
export default function AccountSync() {
  useEffect(startAccount, []);
  return null;
}
