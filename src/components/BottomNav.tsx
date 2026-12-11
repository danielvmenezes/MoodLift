"use client";

import { CalendarHeart, CircleUserRound, NotebookPen, Quote, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./BottomNav.module.css";

type NavItem = { label: string; icon: LucideIcon; href: string };

const ITEMS: NavItem[] = [
  { label: "Profile", icon: CircleUserRound, href: "/profile" },
  { label: "Quotes", icon: Quote, href: "/" },
  { label: "Week", icon: CalendarHeart, href: "/week" },
  { label: "Journal", icon: NotebookPen, href: "/journal" },
];

export default function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className={styles.nav} aria-label="Main" data-testid="bottom-nav">
      {ITEMS.map(({ label, icon: Icon, href }) => {
        const active = pathname === href;
        return (
          <Link key={label} href={href} className={styles.item} aria-current={active ? "page" : undefined}>
            <Icon size={20} strokeWidth={active ? 2.25 : 2} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
