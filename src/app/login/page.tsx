import { devLoginAllowed, entraConfigured } from "@/lib/dev";
import { ROLE_LABEL, type Role } from "@/lib/constants";
import { prisma } from "@/server/db";

const known: Record<string, string> = {
  entra: "Microsoft sign-in isn't configured yet. The steps are in the README. Use a development sign-in below if you are running this locally.",
  disabled: "This account is switched off.",
  denied: "Microsoft didn't finish sign-in. Try again.",
  staff: "That account isn't on the staff list.",
  tenant: "That Microsoft account isn't in the Trusted Technology tenant.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const error = params.error ? known[params.error] || params.error : "";
  const dev = devLoginAllowed();
  const users = dev ? await prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" } }) : [];
  const microsoft = entraConfigured();

  return (
    <div className="min-h-screen">
      <header className="bg-ink px-5 py-4">
        <img src="/logo.svg" alt="Trusted Technology" className="h-10 w-auto" />
      </header>
      <div className="mx-auto flex max-w-lg flex-col px-5 py-8">
      <h1 className="font-display text-5xl text-ink">Support</h1>
      <p className="mt-3 text-base leading-relaxed text-mute">
        Tickets for the engineers&apos; phones. Sign in with your Microsoft 365 work account. Add this page to your home screen and it opens like an app.
      </p>

      {error ? <p className="mt-6 rounded-2xl bg-rose-soft px-4 py-3 text-sm text-rose">{error}</p> : null}

      {microsoft ? (
        <a href="/api/auth/signin" className="mt-8 flex min-h-12 items-center justify-center bg-teal px-4 py-3 text-center text-base font-semibold tracking-wide text-white">
          Sign in with Microsoft
        </a>
      ) : (
        <p className="mt-8 rounded-2xl border border-line bg-card px-4 py-3 text-sm leading-relaxed">
          Microsoft sign-in is waiting on the Entra app registration and admin consent. Until then, local development can use the placeholder staff below.
        </p>
      )}

      {dev && users.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-mute">Development sign-in</h2>
          <p className="mt-1 text-sm text-mute">These are placeholder people, not live Microsoft accounts. This list is hidden in production.</p>
          <ul className="mt-3 space-y-2">
            {users.map((user) => (
              <li key={user.id}>
                <form action="/api/auth/dev" method="post">
                  <input type="hidden" name="userId" value={user.id} />
                  <button type="submit" className="flex min-h-14 w-full items-center justify-between rounded-2xl border border-line bg-card px-4 py-3 text-left shadow-card">
                    <span>
                      <span className="block font-semibold">{user.name}</span>
                      <span className="block text-sm text-mute">{user.email}</span>
                    </span>
                    <span className="text-xs font-semibold uppercase tracking-wide text-teal-dark">{ROLE_LABEL[user.role as Role]}</span>
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      </div>
    </div>
  );
}
