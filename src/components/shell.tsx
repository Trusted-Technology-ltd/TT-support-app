import Link from "next/link";
import type { Role } from "@/lib/constants";
import { ROLE_LABEL } from "@/lib/constants";

const links = [
  { href: "/tickets", label: "Tickets" },
  { href: "/clients", label: "Clients" },
  { href: "/stats", label: "Stats" },
];

export function AppShell({
  user,
  shadow,
  children,
}: {
  user: { name: string; role: Role };
  shadow: boolean;
  children: React.ReactNode;
}) {
  const nav = user.role === "ENGINEER" ? links : [...links, { href: "/settings", label: "Settings" }];
  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/tickets" className="min-w-0">
            <span className="font-display text-xl leading-none text-ink">Trusted</span>
            <span className="mt-0.5 block text-[11px] font-semibold uppercase tracking-[0.16em] text-teal">Support</span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {nav.map((item) => (
              <Link key={item.href} href={item.href} className="rounded-full px-3 py-2 text-sm font-medium text-ink hover:bg-paper">
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-3 text-right">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{user.name}</p>
              <p className="text-xs text-mute">{ROLE_LABEL[user.role]}</p>
            </div>
            <form action="/api/auth/signout" method="post">
              <button type="submit" className="rounded-full border border-line px-3 py-2 text-xs font-semibold">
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
      <main className="mx-auto w-full max-w-5xl px-4 py-5 pb-28 md:pb-10">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }}>
          {nav.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className="flex min-h-14 items-center justify-center text-sm font-semibold text-ink">
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
