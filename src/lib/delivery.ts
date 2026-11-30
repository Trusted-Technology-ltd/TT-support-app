export type DeliveryKind = "reply" | "resolution" | "note" | "close" | "digest";

export type DeliveryPlan = "send" | "hold" | "none";

/**
 * Shadow mode reads mail and records what would have been sent.
 * Notes and Closed never email the client. Resolved does, once.
 */
export function planDelivery(input: { shadow: boolean; kind: DeliveryKind }): DeliveryPlan {
  if (input.kind === "note" || input.kind === "close") return "none";
  if (input.shadow) return "hold";
  return "send";
}

export function statusEmailKind(status: string): "resolution" | "none" {
  if (status === "RESOLVED") return "resolution";
  return "none";
}

export function envAllowsSend(env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env): boolean {
  return env.SHADOW_MODE === "false";
}
