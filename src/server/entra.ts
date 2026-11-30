import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { prisma } from "./db";
import { writeSession } from "./session";
import type { Role } from "@/lib/constants";

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function jwks(tenant: string) {
  const existing = jwksCache.get(tenant);
  if (existing) return existing;
  const set = createRemoteJWKSet(new URL(`https://login.microsoftonline.com/${tenant}/discovery/v2.0/keys`));
  jwksCache.set(tenant, set);
  return set;
}

export async function completeEntraLogin(idToken: string, nonce: string): Promise<{ role: Role }> {
  const tenant = process.env.ENTRA_TENANT_ID;
  const clientId = process.env.ENTRA_CLIENT_ID;
  if (!tenant || !clientId) throw new Error("Microsoft sign-in is not configured.");

  const { payload } = await jwtVerify(idToken, jwks(tenant), {
    audience: clientId,
    issuer: `https://login.microsoftonline.com/${tenant}/v2.0`,
  });
  const claims = payload as JWTPayload & {
    nonce?: string;
    tid?: string;
    oid?: string;
    name?: string;
    email?: string;
    preferred_username?: string;
    upn?: string;
  };
  if (claims.nonce !== nonce) throw new Error("Sign-in session didn't match. Try again.");
  if (claims.tid !== tenant) throw new Error("That Microsoft account isn't in the Trusted Technology tenant.");

  const email = emailFromClaims(claims);
  if (!email) throw new Error("Microsoft didn't share an email address for this account.");
  const name = typeof claims.name === "string" && claims.name.trim() ? claims.name.trim() : email;

  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    if (process.env.AUTO_PROVISION === "false") {
      throw new Error("This account isn't on the staff list.");
    }
    user = await prisma.user.create({
      data: { email, name, role: "ENGINEER", entraOid: typeof claims.oid === "string" ? claims.oid : null },
    });
  }
  if (!user.active) throw new Error("This account is switched off.");
  if (!user.entraOid && typeof claims.oid === "string") {
    await prisma.user.update({ where: { id: user.id }, data: { entraOid: claims.oid } });
  }

  await writeSession({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role as Role,
  });
  return { role: user.role as Role };
}

function emailFromClaims(payload: { email?: string; preferred_username?: string; upn?: string }): string {
  const candidates = [payload.email, payload.preferred_username, payload.upn];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.includes("@")) return candidate.trim().toLowerCase();
  }
  return "";
}
