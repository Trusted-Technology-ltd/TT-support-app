/** Absolute URL for redirects. Never send people to 0.0.0.0, which drops the session cookie. */
export function absoluteUrl(path: string, request: Request): URL {
  const configured = process.env.APP_BASE_URL?.trim();
  if (configured) return new URL(path, configured.endsWith("/") ? configured : `${configured}/`);

  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = forwardedHost || request.headers.get("host") || "";
  if (host && !host.startsWith("0.0.0.0")) {
    const forwardedProto = request.headers.get("x-forwarded-proto");
    const proto = forwardedProto || new URL(request.url).protocol.replace(":", "") || "http";
    return new URL(path, `${proto}://${host}`);
  }
  return new URL(path, "http://localhost:3000");
}
