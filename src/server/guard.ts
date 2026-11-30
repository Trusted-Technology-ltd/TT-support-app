import { redirect } from "next/navigation";
import type { Role } from "@/lib/constants";
import { prisma } from "./db";
import { clearSession, getSession, type SessionUser } from "./session";

export async function requireUser(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) redirect("/login");
  const user = await prisma.user.findUnique({ where: { id: session.id } });
  if (!user || !user.active) {
    await clearSession();
    redirect("/login?error=disabled");
  }
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role as Role,
  };
}

export async function requireOffice(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role === "ENGINEER") redirect("/tickets");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/settings");
  return user;
}
