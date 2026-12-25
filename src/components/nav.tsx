"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/facturas", label: "Facturas" },
  { href: "/resultado", label: "Resultado" },
  { href: "/cargar", label: "Cargar" },
  { href: "/cuenta", label: "Cuenta" },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav className="nav-links" aria-label="Principal">
      {LINKS.map(({ href, label }) => (
        <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined}>{label}</Link>
      ))}
    </nav>
  );
}
