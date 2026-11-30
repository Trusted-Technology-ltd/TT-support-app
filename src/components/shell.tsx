import Link from "next/link";
import type { Role } from "@/lib/constants";
import { ROLE_LABEL } from "@/lib/constants";
import { homePath } from "@/lib/home";

export function AppShell({
  user,
  shadow,
  children,
}: {
  user: { name: string; role: Role };
  shadow: boolean;
  children: React.ReactNode;
}) {
  const nav =
    user.role === "ENGINEER"
      ? [
          { href: "/tickets", label: "Tickets" },
          { href: "/clients", label: "Clients" },
          { href: "/stats", label: "Stats" },
        ]
      : [
          { href: "/board", label: "Board" },
          { href: "/tickets?stay=1", label: "Phone" },
          { href: "/clients", label: "Clients" },
          { href: "/stats", label: "Stats" },
          { href: "/settings", label: "Settings" },
        ];
  return (
    <div className="min-h-screen">
      <header className="bg-ink text-white">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4 px-4 py-3">
          <Link href={homePath(user.role)} className="shrink-0" aria-label="Trusted Technology support">
            <img src="/logo.svg" alt="" className="h-8 w-auto sm:h-9" />
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {nav.map((item) => (
              <Link key={item.href} href={item.href} className="px-3 py-2 text-sm font-medium tracking-wide text-white hover:text-teal">
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-3 text-right">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{user.name}</p>
              <p className="text-xs text-white/70">{ROLE_LABEL[user.role]}</p>
            </div>
            <form action="/api/auth/signout" method="post">
              <button type="submit" className="border border-white/40 px-3 py-2 text-xs font-semibold tracking-wide text-white">
                Sign out
              </button>
            </form>
          </div>
        </div>
        {shadow ? (
          <p className="bg-amber-soft px-4 py-2 text-center text-sm font-medium text-amber">
            Shadow mode. The mailbox can be read. Nothing is sent.
          </p>
        ) : (
          <p className="bg-rose-soft px-4 py-2 text-center text-sm font-medium text-rose">
            Shadow mode is off. Replies go out from support@.
          </p>
        )}
      </header>
      <main className="mx-auto w-full max-w-[1600px] px-4 py-5 pb-28 md:pb-10">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }}>
          {nav.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className="flex min-h-14 items-center justify-center text-sm font-semibold tracking-wide text-ink">
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
