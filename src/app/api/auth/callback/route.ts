import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { homePath } from "@/lib/home";
import { absoluteUrl } from "@/lib/url";
import { completeEntraLogin } from "@/server/entra";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const error = url.searchParams.get("error_description") || url.searchParams.get("error");
  if (error) return NextResponse.redirect(absoluteUrl(`/login?error=${encodeURIComponent(error)}`, request));

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const jar = await cookies();
  const expected = jar.get("tt_oauth_state")?.value;
  const nonce = jar.get("tt_oauth_nonce")?.value;
  jar.set("tt_oauth_state", "", { path: "/", maxAge: 0 });
  jar.set("tt_oauth_nonce", "", { path: "/", maxAge: 0 });
  if (!code || !state || !expected || state !== expected || !nonce) {
    return NextResponse.redirect(absoluteUrl("/login?error=denied", request));
  }

  const tenant = process.env.ENTRA_TENANT_ID;
  const clientId = process.env.ENTRA_CLIENT_ID;
  const secret = process.env.ENTRA_CLIENT_SECRET;
  const redirectUri = process.env.ENTRA_REDIRECT_URI || absoluteUrl("/api/auth/callback", request).toString();
  if (!tenant || !clientId || !secret) {
    return NextResponse.redirect(absoluteUrl("/login?error=entra", request));
  }

  try {
    const response = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: secret,
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        scope: "openid profile email",
      }),
    });
    const json = (await response.json()) as { id_token?: string; error_description?: string };
    if (!response.ok || !json.id_token) {
      throw new Error(json.error_description || "Microsoft didn't return a sign-in token.");
    }
    const signedIn = await completeEntraLogin(json.id_token, nonce);
    return NextResponse.redirect(absoluteUrl(homePath(signedIn.role), request));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Microsoft sign-in failed.";
    return NextResponse.redirect(absoluteUrl(`/login?error=${encodeURIComponent(message)}`, request));
  }
}
