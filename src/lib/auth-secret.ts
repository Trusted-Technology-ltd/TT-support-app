const DEV_SECRET = "dev-only-secret-change-me-now";

export function authSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET?.trim();
  const placeholder = !secret || secret.startsWith("replace-with") || secret.length < 16;
  if (!placeholder) return new TextEncoder().encode(secret);
  if (process.env.NODE_ENV !== "production") return new TextEncoder().encode(DEV_SECRET);
  throw new Error("Set AUTH_SECRET to a random string of at least 16 characters.");
}
