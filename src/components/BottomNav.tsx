"use client";

import { Heart, NotebookPen, Quote, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./BottomNav.module.css";

// Mood has no page yet, so it has no href.
type NavItem = { label: string; icon: LucideIcon; href?: string };

const ITEMS: NavItem[] = [
  { label: "Mood", icon: Heart },
  { label: "Quotes", icon: Quote, href: "/" },
  { label: "Journal", icon: NotebookPen, href: "/journal" },
];

export default function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className={styles.nav} aria-label="Main" data-testid="bottom-nav">
      {ITEMS.map(({ label, icon: Icon, href }) => {
        const active = href !== undefined && pathname === href;
        const content = (
          <>
            <Icon size={20} strokeWidth={active ? 2.25 : 2} aria-hidden="true" />
            <span>{label}</span>
          </>
        );
        return href ? (
          <Link key={label} href={href} className={styles.item} aria-current={active ? "page" : undefined}>
            {content}
          </Link>
        ) : (
          <button key={label} type="button" className={styles.item} aria-disabled="true" title="Coming soon">
            {content}
          </button>
        );
      })}
    </nav>
  );
}
