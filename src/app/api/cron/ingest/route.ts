import { NextResponse } from "next/server";
import { cronAuthorised } from "@/server/cron";
import { ingestMailbox } from "@/server/ingest";

async function handle(request: Request) {
  if (!cronAuthorised(request)) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const result = await ingestMailbox();
  return NextResponse.json(result);
}

export const GET = handle;
export const POST = handle;
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
