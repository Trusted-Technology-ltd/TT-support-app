import { randomBytes } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { entraConfigured } from "@/lib/dev";
import { absoluteUrl } from "@/lib/url";

export async function GET(request: Request) {
  if (!entraConfigured()) {
    return NextResponse.redirect(absoluteUrl("/login?error=entra", request));
  }
  const tenant = process.env.ENTRA_TENANT_ID!;
  const clientId = process.env.ENTRA_CLIENT_ID!;
  const redirectUri = process.env.ENTRA_REDIRECT_URI || absoluteUrl("/api/auth/callback", request).toString();
  const state = randomBytes(24).toString("hex");
  const nonce = randomBytes(24).toString("hex");
  const jar = await cookies();
  const options = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  };
  jar.set("tt_oauth_state", state, options);
  jar.set("tt_oauth_nonce", nonce, options);

  const url = new URL(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_mode", "query");
  url.searchParams.set("scope", "openid profile email");
  url.searchParams.set("state", state);
  url.searchParams.set("nonce", nonce);
  return NextResponse.redirect(url);
}
