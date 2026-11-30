export function homePath(role: string): "/board" | "/tickets" {
  return role === "ADMIN" || role === "OFFICE" ? "/board" : "/tickets";
}
