import { NextResponse } from "next/server";
import { syncClients } from "@/server/clients";
import { cronAuthorised } from "@/server/cron";

async function handle(request: Request) {
  if (!cronAuthorised(request)) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const result = await syncClients();
  return NextResponse.json(result);
}

export const GET = handle;
export const POST = handle;
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
