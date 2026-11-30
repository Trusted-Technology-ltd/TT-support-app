import { NextResponse } from "next/server";
import { cronAuthorised } from "@/server/cron";
import { runDigest } from "@/server/digests";

async function handle(request: Request) {
  if (!cronAuthorised(request)) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const result = await runDigest("visit");
  return NextResponse.json({ delivered: result.delivered, detail: result.detail });
}

export const GET = handle;
export const POST = handle;
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
