import { NextResponse } from "next/server";
import { absoluteUrl } from "@/lib/url";
import { clearSession } from "@/server/session";

export async function POST(request: Request) {
  await clearSession();
  return NextResponse.redirect(absoluteUrl("/login", request), 303);
}
