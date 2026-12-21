"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function AdminNavigation() {
  const pathname = usePathname();
  const hours = pathname === "/admin/heures";
  return (
    <nav className="admin-section-navigation" aria-label="Administration">
      <Link href="/admin" aria-current={hours ? undefined : "page"}>Bons de pilotage</Link>
      <Link href="/admin/heures" aria-current={hours ? "page" : undefined}>Heures et frais</Link>
    </nav>
  );
}
