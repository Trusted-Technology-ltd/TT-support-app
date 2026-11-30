import { NextResponse } from "next/server";
import type { Role } from "@/lib/constants";
import { devLoginAllowed } from "@/lib/dev";
import { homePath } from "@/lib/home";
import { absoluteUrl } from "@/lib/url";
import { prisma } from "@/server/db";
import { writeSession } from "@/server/session";

export async function POST(request: Request) {
  if (!devLoginAllowed()) {
    return NextResponse.json({ error: "Development sign-in is switched off." }, { status: 403 });
  }
  const form = await request.formData();
  const userId = String(form.get("userId") || "");
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.active) {
    return NextResponse.redirect(absoluteUrl("/login?error=disabled", request), 303);
  }
  await writeSession({ id: user.id, email: user.email, name: user.name, role: user.role as Role });
  return NextResponse.redirect(absoluteUrl(homePath(user.role), request), 303);
}
