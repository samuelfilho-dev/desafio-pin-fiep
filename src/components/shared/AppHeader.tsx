"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Network, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV_ITEMS: { href: string; label: string; icon?: LucideIcon }[] = [
  { href: "/overview", label: "Visão geral" },
  { href: "/supply-chain", label: "Cadeia produtiva", icon: Network },
];

interface NavItemProps {
  href: string;
  label: string;
  icon?: LucideIcon;
  active?: boolean;
}

function NavLink({ href, label, icon: Icon, active }: NavItemProps) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-11 items-center gap-2 rounded-md px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
        active
          ? "border border-white/20 bg-white/10 text-white hover:bg-white/15"
          : "text-[#d3e1da] hover:bg-white/10 hover:text-white",
      )}
    >
      {Icon && <Icon className="size-4" aria-hidden="true" />}
      {label}
    </Link>
  );
}

export function AppHeader() {
  const pathname = usePathname();

  return (
    <header className="border-b border-brand-border bg-brand text-white">
      <div className="mx-auto flex min-h-20 max-w-340 flex-wrap items-center justify-between gap-4 px-5 py-3 sm:px-8">
        <Link
          href="/overview"
          className="flex min-h-11 items-center gap-3 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
        >
          <span className="grid size-10 place-items-center rounded-md bg-brand-soft text-sm font-extrabold tracking-tight text-brand">
            PIN
          </span>
          <span>
            <span className="block text-sm font-semibold leading-tight">
              Plataforma de Inteligência
            </span>
            <span className="mt-1 block text-xs text-brand-muted">
              Sistema Fiep
            </span>
          </span>
        </Link>

        <nav
          aria-label="Navegação principal"
          className="flex items-center gap-1"
        >
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.href}
              {...item}
              active={pathname.startsWith(item.href)}
            />
          ))}
        </nav>
      </div>
    </header>
  );
}
